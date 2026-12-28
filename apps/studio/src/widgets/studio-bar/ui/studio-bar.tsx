import { PenLine, Search } from 'lucide-react'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { NewPost } from '@/features/new-post'
import { LensBar, useReader } from '@/features/see-as-reader'
import { StudioFrameContext, TopBar } from '@/shared/ui/top-bar'

export function StudioBar({ category, forReader = true }: { category?: string; forReader?: boolean }) {
  const { t } = useTranslation()
  const { menuBeside, openSearch } = useContext(StudioFrameContext)
  const { shown } = useReader()
  const tools = !menuBeside && !shown && (
    <>
      <button className="round" aria-label={t('posts.search.title')} onClick={openSearch}>
        <Search />
      </button>
      <NewPost category={category} className="round write" label={t('posts.new')}>
        <PenLine />
      </NewPost>
    </>
  )
  if (forReader) return <LensBar>{tools}</LensBar>
  return (
    <TopBar always>
      <div className="bar-name" />
      {tools}
    </TopBar>
  )
}
