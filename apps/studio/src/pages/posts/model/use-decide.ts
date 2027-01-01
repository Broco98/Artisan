import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { categoriesKey } from '@/entities/category'
import { deletePost, postsKey, publishPost, unpublishPost } from '@/entities/post'
import { useTrashNotice } from '@/features/undo-trash'
import type { PostSummary } from '@/shared/api'
import { useClearNotice, useNotice } from '@/shared/ui/notice'

interface Seen {
  id: string
  version: number
}

interface Outcome {
  changed: Seen[]
  failed: string[]
}

async function oneByOne(posts: Seen[], act: (post: Seen) => Promise<Seen>): Promise<Outcome> {
  const outcome: Outcome = { changed: [], failed: [] }
  for (const post of posts) {
    try {
      outcome.changed.push(await act(post))
    } catch {
      outcome.failed.push(post.id)
    }
  }
  return outcome
}

const publishAll = (posts: Seen[]) => oneByOne(posts, ({ id, version }) => publishPost(id, { version }))
const hideAll = (posts: Seen[]) => oneByOne(posts, ({ id }) => unpublishPost(id))
const deleteAll = (posts: Seen[]) =>
  oneByOne(posts, async (post) => {
    await deletePost(post.id)
    return post
  })

export function useDecide(keepPicked: (failed: string[]) => void) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const clearNotice = useClearNotice()
  const { named, sayDeleted } = useTrashNotice()
  const mutation = useMutation({
    mutationFn: ({ posts, act }: { posts: Seen[]; act: (posts: Seen[]) => Promise<Outcome> }) => act(posts),
    onSuccess: () =>
      Promise.all([
        cache.invalidateQueries({ queryKey: postsKey }),
        cache.invalidateQueries({ queryKey: categoriesKey }),
      ]),
  })

  async function run(kind: 'publish' | 'hide', posts: Seen[], canUndo: boolean) {
    clearNotice()
    const { changed, failed } = await mutation.mutateAsync({ posts, act: kind === 'publish' ? publishAll : hideAll })
    keepPicked(failed)
    const words = [
      changed.length > 0 && t(`posts.decide.${kind}.done`, { count: changed.length }),
      failed.length > 0 && t(`posts.decide.${kind}.failed`, { count: failed.length }),
    ]
    const undo = canUndo && changed.length > 0 ? () => void run('publish', changed, false) : undefined
    say(words.filter(Boolean).join(' '), undo)
  }

  async function remove(posts: PostSummary[]) {
    clearNotice()
    const deletable = posts.filter((post) => post.state !== 'public')
    const shown = posts.filter((post) => post.state === 'public').map(({ id }) => id)
    const { changed, failed } = await mutation.mutateAsync({ posts: deletable, act: deleteAll })
    keepPicked([...failed, ...shown])
    const [only] = posts.filter(({ id }) => id === changed[0]?.id)
    const what = changed.length === 1 && only ? named(only.title) : t('posts.decide.delete.many', { count: changed.length })
    const words = [
      changed.length > 0 && t('trash.deleted', { what }),
      failed.length > 0 && t('posts.decide.delete.failed', { count: failed.length }),
      shown.length > 0 && t('posts.decide.delete.public', { count: shown.length }),
    ]
    const said = words.filter(Boolean).join(' ')
    if (changed.length > 0) sayDeleted(said, changed.map(({ id }) => id))
    else say(said)
  }

  return {
    busy: mutation.isPending,
    publish: (posts: Seen[]) => run('publish', posts, false),
    remove,
    hide: (posts: Seen[], canUndo: boolean) => run('hide', posts, canUndo),
  }
}
