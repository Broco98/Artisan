import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { categoriesQuery, flattenCategories } from '@/entities/category'
import { postByNumber, postQuery } from '@/entities/post'
import type { ReaderPlace } from '../lib/reader-place'

export function useFollow() {
  const cache = useQueryClient()
  const navigate = useNavigate()

  async function categoryId(number: number) {
    const tree = await cache.ensureQueryData(categoriesQuery)
    return flattenCategories(tree.categories).find((row) => row.category.number === number)?.category.id
  }

  return async (place: ReaderPlace, chosen: { grid?: true; oldest?: true }) => {
    if (place.to === 'post') {
      const post = await postByNumber(place.number)
      cache.setQueryData(postQuery(post.id).queryKey, post)
      return navigate({ to: '/posts/$postId', params: { postId: post.id }, search: (now) => ({ ...now, ...chosen }) })
    }
    const category = place.to === 'category' ? await categoryId(place.number) : undefined
    return navigate({ to: place.to === 'home' ? '/home' : '/posts', search: (now) => ({ ...now, ...chosen, category }) })
  }
}
