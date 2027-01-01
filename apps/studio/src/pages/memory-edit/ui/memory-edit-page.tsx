import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useBlocker, useNavigate } from '@tanstack/react-router'
import { BookOpen, Ellipsis, FolderInput, Pencil } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PathWindow, memoriesQuery, memoryQuery, moveMemory, updateMemory } from '@/entities/drawer'
import { ConflictDialog, SaveStatus, useReload, useSavingAutosave } from '@/features/autosave'
import { ApiError, versionConflict, type DrawerFile } from '@/shared/api'
import { errorMessage } from '@/shared/lib/error-message'
import { formatDateTime } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/shared/ui/menu'
import { useNotice } from '@/shared/ui/notice'
import { PagePath, PathLink } from '@/shared/ui/page-path'
import { TopBar } from '@/shared/ui/top-bar'
import { asShownInTextarea, editKeepingLineEnds } from '../lib/line-ends'
import { MemoryText } from './memory-text'
import './memory-edit.css'

const MAX_BODY_BYTES = 1024 * 1024
const MOST_BYTES_PER_UNIT = 3

const route = getRouteApi('/owner/memory/$')

const refetchOnlyOnOpen = {
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const

export function MemoryEditPage() {
  const { t } = useTranslation()
  const { _splat: path = '' } = route.useParams()
  const memory = useQuery({ ...memoryQuery(path), ...refetchOnlyOnOpen })
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [path])

  if (memory.isError) {
    const notFound = t('memory.notFound')
    return (
      <>
        <TopBar always>
          <MemoryPath path={path} />
        </TopBar>
        <main className="page">
          <p role="alert" className="text-destructive">
            {errorMessage(memory.error, { not_found: notFound, validation: notFound })}
          </p>
        </main>
      </>
    )
  }
  if (!memory.isFetchedAfterMount || !memory.data) {
    return (
      <TopBar always>
        <MemoryPath path={path} />
      </TopBar>
    )
  }
  return <MemoryForm key={path} memory={memory.data} />
}

function MemoryPath({ path }: { path: string }) {
  const { t } = useTranslation()
  return (
    <PagePath here={path}>
      <PathLink to="/memory" search={true}>
        {t('memory.title')}
      </PathLink>
    </PagePath>
  )
}

function MemoryForm({ memory }: { memory: DrawerFile }) {
  const reload = useReload(memory)
  const [editing, setEditing] = useState(memory.body === '')
  return (
    <MemoryFields
      key={reload.key}
      initial={reload.value}
      editing={editing}
      setEditing={setEditing}
      onLoad={reload.load}
    />
  )
}

function isTooLong(body: string): boolean {
  return body.length * MOST_BYTES_PER_UNIT > MAX_BODY_BYTES && new TextEncoder().encode(body).length > MAX_BODY_BYTES
}

function MemoryFields({
  initial,
  editing,
  setEditing,
  onLoad,
}: {
  initial: DrawerFile
  editing: boolean
  setEditing: (editing: boolean) => void
  onLoad: (memory: DrawerFile) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const say = useNotice()
  const { path } = initial
  const [body, setBody] = useState(initial.body)
  const [updatedAt, setUpdatedAt] = useState(initial.updated_at)
  const [changingPath, setChangingPath] = useState(false)
  const [lostPlace, setLostPlace] = useState(false)
  const version = useRef(initial.version)
  const movedAway = useRef(false)
  const openPathWindow = useRef(false)

  function received(saved: DrawerFile) {
    version.current = saved.version
    setUpdatedAt(saved.updated_at)
    setLostPlace(false)
    queryClient.setQueryData(memoryQuery(path).queryKey, saved)
    void queryClient.invalidateQueries(memoriesQuery)
  }

  const autosave = useSavingAutosave<string, DrawerFile>(
    (value, how) => updateMemory(path, { body: value, version: version.current }, how).catch(noticeLostPlace),
    received,
  )

  function noticeLostPlace(error: unknown): never {
    if (error instanceof ApiError && error.code === 'not_found') setLostPlace(true)
    throw error
  }

  function type(typed: string) {
    const next = editKeepingLineEnds(body, typed)
    setBody(next)
    autosave.change(next)
  }

  async function move(to: string) {
    if (!(await autosave.flush())) {
      setChangingPath(false)
      say(t('memory.path.saveFirst'))
      return
    }
    try {
      const moved = await moveMemory(path, { path: to, version: version.current })
      movedAway.current = true
      queryClient.setQueryData(memoryQuery(moved.path).queryKey, moved)
      void queryClient.invalidateQueries(memoriesQuery)
      await navigate({ to: '/memory/$', params: { _splat: moved.path }, search: true, replace: true })
      queryClient.removeQueries(memoryQuery(path))
    } catch (error) {
      const theirs = versionConflict<DrawerFile>(error)
      if (theirs === null) throw error
      autosave.reportConflict(theirs, body)
    }
  }

  useEffect(() => {
    if (autosave.conflict) setChangingPath(false)
  }, [autosave.conflict])

  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (next.pathname === current.pathname || next.pathname === '/login' || movedAway.current || lostPlace) return false
      const saved = await autosave.flush()
      if (!saved) say(t('memory.save.stay'))
      return !saved
    },
    enableBeforeUnload: ['pending', 'saving', 'error', 'conflict'].includes(autosave.status),
  })

  const status =
    autosave.status === 'idle'
      ? null
      : t(`memory.save.${lostPlace ? 'lostPlace' : autosave.waitingForNetwork ? 'offline' : autosave.status}`)

  return (
    <>
      <TopBar always>
        <MemoryPath path={path} />
        <SaveStatus status={autosave.status} text={status} />
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          {editing ? <BookOpen /> : <Pencil />}
          {t(editing ? 'memory.read' : 'memory.edit')}
        </Button>
        <Menu>
          <MenuTrigger className="round" aria-label={t('memory.menu')}>
            <Ellipsis />
          </MenuTrigger>
          <MenuContent
            align="end"
            onCloseAutoFocus={() => {
              if (openPathWindow.current) setChangingPath(true)
              openPathWindow.current = false
            }}
          >
            <MenuItem onSelect={() => (openPathWindow.current = true)}>
              <FolderInput />
              {t('memory.path.change')}
            </MenuItem>
          </MenuContent>
        </Menu>
      </TopBar>
      <main className="page flex flex-col gap-5">
        <header className="memory-head">
          <h1 className="page-title">{path}</h1>
          <time dateTime={updatedAt}>{t('memory.updatedAt', { at: formatDateTime(updatedAt) })}</time>
        </header>
        {lostPlace && (
          <p role="alert" className="text-destructive">
            {t('memory.lostPlace')}
          </p>
        )}
        {isTooLong(body) && (
          <p role="alert" className="text-destructive">
            {t('memory.tooLong')}
          </p>
        )}
        {editing ? (
          <textarea
            className="memory-editor"
            aria-label={t('memory.body')}
            autoFocus
            spellCheck={false}
            value={asShownInTextarea(body)}
            onChange={(event) => type(event.target.value)}
          />
        ) : body.trim() === '' ? (
          <p className="text-muted-foreground">{t('memory.blank')}</p>
        ) : (
          <MemoryText body={body} />
        )}
      </main>
      {changingPath && (
        <PathWindow
          title={t('memory.path.change')}
          action={t('memory.path.change')}
          initial={path}
          save={move}
          close={() => setChangingPath(false)}
        />
      )}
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
    </>
  )
}
