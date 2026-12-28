import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { categoriesKey } from '@/entities/category'
import { postsKey, publishPost, unpublishPost } from '@/entities/post'
import type { Post } from '@/shared/api'
import { useClearNotice, useNotice } from '@/shared/ui/notice'

interface Seen {
  id: string
  version: number
}

interface Outcome {
  changed: Post[]
  failed: string[]
}

async function oneByOne(posts: Seen[], act: (post: Seen) => Promise<Post>): Promise<Outcome> {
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

export function useDecide(keepPicked: (failed: string[]) => void) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const say = useNotice()
  const clearNotice = useClearNotice()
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

  return {
    busy: mutation.isPending,
    publish: (posts: Seen[]) => run('publish', posts, false),
    hide: (posts: Seen[], canUndo: boolean) => run('hide', posts, canUndo),
  }
}
