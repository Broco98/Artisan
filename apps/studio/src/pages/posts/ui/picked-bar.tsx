import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { accessOf } from '@/entities/post'
import type { PostSummary } from '@/shared/api'
import { AskDialog, type Question } from '@/shared/ui/ask-dialog'
import { Button } from '@/shared/ui/button'
import type { useDecide } from '../model/use-decide'

const NAMED_AT_ONCE = 3
const GLIMPSE = 18

export function PickedBar({
  posts,
  decide,
  stop,
}: {
  posts: PostSummary[]
  decide: ReturnType<typeof useDecide>
  stop: () => void
}) {
  const { t } = useTranslation()
  const [question, setQuestion] = useState<Question | null>(null)
  const shown = posts.filter((post) => accessOf(post) !== 'private')
  const unpublished = posts.filter((post) => accessOf(post) !== 'public')

  function askToPublish() {
    const ready = unpublished.filter((post) => post.publish_needs.length === 0)
    const left = unpublished.filter((post) => post.publish_needs.length > 0)
    const reasons: string[] = left.slice(0, NAMED_AT_ONCE).map((post) =>
      t('posts.decide.publish.lacks', {
        name: nameOf(post),
        what: post.publish_needs.map((need) => t(`posts.needs.${need}`)).join(', '),
      }),
    )
    if (left.length > NAMED_AT_ONCE)
      reasons.push(t('posts.decide.publish.lacksMore', { count: left.length - NAMED_AT_ONCE }))
    if (ready.length === 0)
      return setQuestion({
        title: t('posts.decide.publish.notYet'),
        lines: [t('posts.decide.publish.needs'), ...reasons],
      })
    setQuestion({
      title: t('posts.decide.publish.title', { count: ready.length }),
      lines: [
        t('posts.decide.publish.everyone'),
        ...(left.length > 0 ? [t('posts.decide.publish.without', { count: left.length }), ...reasons] : []),
      ],
      yes: t('posts.decide.publish.button'),
      done: () => void decide.publish(ready),
    })
  }

  function hide() {
    if (!shown.some((post) => post.has_changes)) return void decide.hide(shown, true)
    setQuestion({
      title: t('posts.decide.hide.title', { count: shown.length }),
      lines: [t('posts.decide.hide.readers'), t('posts.decide.hide.changed')],
      yes: t('posts.decide.hide.button'),
      done: () => void decide.hide(shown, false),
    })
  }

  function remove() {
    if (posts.some((post) => post.state !== 'public')) return void decide.remove(posts)
    setQuestion({ title: t('trash.publicTitle'), lines: [t('trash.publicHelp')] })
  }

  function nameOf(post: PostSummary) {
    return post.title.trim() || (post.excerpt ? post.excerpt.slice(0, GLIMPSE) + '…' : t('posts.untitled'))
  }

  return (
    <div className="picked" role="toolbar" aria-label={t('posts.decide.label')}>
      <b aria-live="polite">{t('posts.decide.count', { count: posts.length })}</b>
      {unpublished.length > 0 && (
        <Button size="sm" disabled={decide.busy} onClick={askToPublish}>
          {t('posts.decide.publish.button')}
        </Button>
      )}
      {shown.length > 0 && (
        <Button variant="secondary" size="sm" disabled={decide.busy} onClick={hide}>
          {t('posts.decide.hide.button')}
        </Button>
      )}
      <Button variant="secondary" size="sm" disabled={decide.busy} onClick={remove}>
        {t('posts.decide.delete.button')}
      </Button>
      <button className="round" aria-label={t('posts.decide.stop')} disabled={decide.busy} onClick={stop}>
        <X />
      </button>
      <AskDialog question={question} close={() => setQuestion(null)} />
    </div>
  )
}
