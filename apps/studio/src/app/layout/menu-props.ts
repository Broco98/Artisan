export const UNCATEGORIZED = 'none'

export interface MenuProps {
  category?: string
  holding?: string
  flip: () => void
  openSearch: () => void
  editCategories: () => void
  seeBlog: () => void
  logOut: () => void
}
