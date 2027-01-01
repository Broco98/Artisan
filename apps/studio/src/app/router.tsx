import { QueryCache, QueryClient } from '@tanstack/react-query'
import { Outlet, createRootRouteWithContext, createRoute, createRouter, redirect } from '@tanstack/react-router'
import { meQuery, passwordSetupStatus, resumeSession } from '@/entities/owner'
import { CardEditPage } from '@/pages/card-edit'
import { CardsPage, cardsSearch } from '@/pages/cards'
import { HomePage } from '@/pages/home'
import { LoginPage } from '@/pages/login'
import { MemoriesPage } from '@/pages/memories'
import { MemoryEditPage } from '@/pages/memory-edit'
import { PostEditPage } from '@/pages/post-edit'
import { PostsPage } from '@/pages/posts'
import { SettingsPage } from '@/pages/settings'
import { SetupPage } from '@/pages/setup'
import { TrashPage } from '@/pages/trash'
import { isUnauthorized, type Me } from '@/shared/api'
import { NotFound } from './layout/not-found'
import { OwnerLayout } from './layout/owner-layout'

export interface RouterContext {
  queryClient: QueryClient
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onSuccess: (data, query) => {
      if (query.queryKey[0] === meQuery.queryKey[0]) resumeSession(queryClient, data as Me)
    },
  }),
})

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
})

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  beforeLoad: async () => {
    const setup = await passwordSetupStatus().catch(() => null)
    if (setup?.registered === false) throw redirect({ to: '/setup' })
  },
  component: LoginPage,
})

export const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'setup',
  component: SetupPage,
})

interface OwnerSearch {
  category?: string
  show?: 'public' | 'private'
  grid?: boolean
  oldest?: boolean
  reader?: 'blog' | 'post'
}

export const ownerRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'owner',
  validateSearch: (search: Record<string, unknown>): OwnerSearch => ({
    category:
      typeof search.category === 'string' && /^(none|[a-f0-9-]{36})$/.test(search.category)
        ? search.category
        : undefined,
    show: search.show === 'public' || search.show === 'private' ? search.show : undefined,
    grid: search.grid === true || undefined,
    oldest: search.oldest === true || undefined,
    reader: search.reader === 'blog' || search.reader === 'post' ? search.reader : undefined,
  }),
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(meQuery)
    } catch (error) {
      if (isUnauthorized(error)) throw redirect({ to: '/login' })
      throw error
    }
  },
  component: OwnerLayout,
})

export const menuRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/posts', replace: true })
  },
})

export const homeRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'home',
  component: HomePage,
})

export const settingsRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'settings',
  component: SettingsPage,
})

export const cardsRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'cards',
  validateSearch: cardsSearch,
  component: CardsPage,
})

export const cardEditRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'cards/$cardId',
  component: CardEditPage,
})

const memoryDrawerRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'memory',
})

export const memoriesRoute = createRoute({
  getParentRoute: () => memoryDrawerRoute,
  path: '/',
  component: MemoriesPage,
})

export const memoryEditRoute = createRoute({
  getParentRoute: () => memoryDrawerRoute,
  path: '$',
  component: MemoryEditPage,
})

export const postsRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'posts',
  component: PostsPage,
})

export const categoriesRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'categories',
  beforeLoad: () => {
    throw redirect({ to: '/posts', replace: true })
  },
})

const unknownRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: '$',
  component: NotFound,
})

export const postEditRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'posts/$postId',
  component: PostEditPage,
})

export const trashRoute = createRoute({
  getParentRoute: () => ownerRoute,
  path: 'trash',
  component: TrashPage,
})

const routeTree = rootRoute.addChildren([
  loginRoute,
  setupRoute,
  ownerRoute.addChildren([
    menuRoute,
    homeRoute,
    settingsRoute,
    cardsRoute,
    cardEditRoute,
    memoryDrawerRoute.addChildren([memoriesRoute, memoryEditRoute]),
    postsRoute,
    postEditRoute,
    unknownRoute,
    categoriesRoute,
    trashRoute,
  ]),
])

export const router = createRouter({
  routeTree,
  basepath: '/admin',
  context: { queryClient },
  defaultPreload: false,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
