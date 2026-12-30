import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import type { JSONContent } from '@tiptap/core'
import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NEW_CARD, cardQuery, cardsKey, createCard, deleteCard, updateCard } from '@/entities/card'
import {
  ConflictDialog,
  SaveStatus,
  useReload,
  useRemoveThenLeave,
  useSavingAutosave,
} from '@/features/autosave'
import type { Card } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { deviceTimeTitle } from '@/shared/lib/format'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { PagePath, PathLink } from '@/shared/ui/page-path'
import { TopBar } from '@/shared/ui/top-bar'
import { emptyMemo, isMemoEmpty } from './memo'
import { MemoEditor } from './memo-editor'
import { TagInput } from './tag-input'

const route = getRouteApi('/owner/cards/$cardId')

const refetchOnlyOnOpen = {
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const

export function CardEditPage() {
  const { cardId } = route.useParams()
  const navigate = useNavigate()
  const [createdOnThisScreen, setCreatedOnThisScreen] = useState<string | null>(null)
  const keepNewCardFormMounted = cardId === NEW_CARD || cardId === createdOnThisScreen

  if (keepNewCardFormMounted) {
    return (
      <CardForm
        key={NEW_CARD}
        card={null}
        onCreated={(id) => {
          setCreatedOnThisScreen(id)
          void navigate({ to: '/cards/$cardId', params: { cardId: id }, replace: true })
        }}
      />
    )
  }
  return <ExistingCard key={cardId} id={cardId} />
}

function ExistingCard({ id }: { id: string }) {
  const { t } = useTranslation()
  const card = useQuery({ ...cardQuery(id), ...refetchOnlyOnOpen })

  if (card.isError) {
    return (
      <>
        <TopBar always>
          <CardPath />
        </TopBar>
        <Page>
          <p role="alert" className="text-destructive">
            {errorMessage(card.error, { not_found: t('cardEdit.notFound') })}
          </p>
        </Page>
      </>
    )
  }
  if (!card.isFetchedAfterMount || !card.data) return null
  return <CardForm card={card.data} />
}

function Page({ children }: { children: ReactNode }) {
  return <main className="page flex flex-col gap-4">{children}</main>
}

function CardPath({ title }: { title?: string }) {
  const { t } = useTranslation()
  return (
    <PagePath here={title === undefined ? undefined : title.trim() || t('posts.untitled')}>
      <PathLink to="/cards">{t('cards.title')}</PathLink>
    </PagePath>
  )
}

interface Draft {
  title: string
  tags: string[]
  memo: JSONContent
}

function CardForm({ card, onCreated }: { card: Card | null; onCreated?: (id: string) => void }) {
  const reload = useReload(card)
  return <CardFields key={reload.key} initialCard={reload.value} onCreated={onCreated} onLoad={reload.load} />
}

function CardFields({
  initialCard,
  onCreated,
  onLoad,
}: {
  initialCard: Card | null
  onCreated?: (id: string) => void
  onLoad: (card: Card) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(initialCard?.title ?? '')
  const [tags, setTags] = useState(initialCard?.tags ?? [])
  const draft = useRef<Draft>({
    title: initialCard?.title ?? '',
    tags: initialCard?.tags ?? [],
    memo: initialCard?.memo ?? emptyMemo(),
  })
  const id = useRef(initialCard?.id ?? null)
  const version = useRef(initialCard?.version ?? 0)
  const savedTitle = useRef(initialCard?.title ?? null)
  const [hasCard, setHasCard] = useState(initialCard !== null)
  const stillOnThisScreen = useRef(true)
  useEffect(() => {
    stillOnThisScreen.current = true
    return () => {
      stillOnThisScreen.current = false
    }
  }, [])

  function received(saved: Card) {
    version.current = saved.version
    savedTitle.current = saved.title
    queryClient.setQueryData(cardQuery(saved.id).queryKey, saved)
    void queryClient.invalidateQueries({ queryKey: [...cardsKey, 'list'] })
  }

  async function store(value: Draft, keepalive: boolean): Promise<Card | null> {
    const blankTitle = value.title.trim() === ''
    if (id.current === null) {
      if (blankTitle && isMemoEmpty(value.memo)) return null
      const title = blankTitle ? deviceTimeTitle() : value.title
      if (blankTitle) fillBlankTitle(title)
      const created = await createCard({ title, tags: value.tags, memo: value.memo }, { keepalive })
      id.current = created.id
      setHasCard(true)
      if (stillOnThisScreen.current) onCreated?.(created.id)
      return created
    }
    const title = blankTitle ? (savedTitle.current ?? deviceTimeTitle()) : value.title
    return updateCard(
      id.current,
      { title, tags: value.tags, memo: value.memo, version: version.current },
      { keepalive },
    )
  }

  const autosave = useSavingAutosave<Draft, Card>((value, { keepalive }) => store(value, keepalive), received)

  const remove = useRemoveThenLeave({
    remove: () => deleteCard(id.current!),
    queryKey: () => cardQuery(id.current!).queryKey,
    listKey: [...cardsKey, 'list'],
    to: '/cards',
  })

  function fillBlankTitle(value: string) {
    if (draft.current.title.trim() !== '') return
    draft.current = { ...draft.current, title: value }
    setTitle(value)
  }

  function change(next: Partial<Draft>) {
    draft.current = { ...draft.current, ...next }
    autosave.change(draft.current)
  }

  function changeTitle(value: string) {
    setTitle(value)
    change({ title: value })
  }

  function changeTags(value: string[]) {
    setTags(value)
    change({ tags: value })
  }

  function restoreSavedTitleIfBlank() {
    if (title.trim() === '' && savedTitle.current !== null) {
      draft.current = { ...draft.current, title: savedTitle.current }
      setTitle(savedTitle.current)
    }
  }

  const statusShownBeforeCreate = autosave.status === 'saving' || autosave.status === 'error'
  const status =
    autosave.status === 'idle' || (!hasCard && !statusShownBeforeCreate)
      ? null
      : t(`cardEdit.save.${autosave.waitingForNetwork ? 'offline' : autosave.status}`)

  return (
    <>
      <TopBar always>
        <CardPath title={title} />
        <SaveStatus status={autosave.status} text={status} />
        {hasCard && (
          <DeleteCard
            pending={remove.isPending}
            onConfirm={() => {
              autosave.discard()
              remove.mutate()
            }}
          />
        )}
      </TopBar>
      <Page>

        {remove.isError && (
          <p role="alert" className="text-destructive">
            {errorMessage(remove.error)}
          </p>
        )}

        <input
          aria-label={t('cardEdit.titleLabel')}
          placeholder={t('cardEdit.titlePlaceholder')}
          className="w-full bg-transparent text-[26px] leading-snug font-[680] tracking-[-0.035em] outline-none placeholder:text-muted-foreground"
          value={title}
          onChange={(e) => changeTitle(e.target.value)}
          onBlur={restoreSavedTitleIfBlank}
        />
        <TagInput tags={tags} onChange={changeTags} />
        <MemoEditor
          initialContent={draft.current.memo}
          onChange={(memo) => change({ memo })}
          autoFocus={initialCard === null}
        />
        <ConflictDialog
          open={autosave.conflict !== null}
          onOverwrite={() => {
            if (autosave.conflict) received(autosave.conflict)
            void autosave.overwrite()
          }}
          onLoad={() => {
            const theirs = autosave.conflict
            if (!theirs) return
            autosave.takeTheirs()
            received(theirs)
            onLoad(theirs)
          }}
        />
      </Page>
    </>
  )
}

function DeleteCard({ pending, onConfirm }: { pending: boolean; onConfirm: () => void }) {
  const { t } = useTranslation()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={pending}>
          <Trash2 />
          {t('cardEdit.delete.button')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('cardEdit.delete.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('cardEdit.delete.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cardEdit.delete.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {t('cardEdit.delete.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
