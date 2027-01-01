import { PenLine, Search } from 'lucide-react'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { NewPost } from '@/features/new-post'
import { StudioFrameContext, TopBar } from '@/shared/ui/top-bar'

export function StudioBar({ category }: { category?: string }) {
  const { t } = useTranslation()
  const { menuBeside, openSearch } = useContext(StudioFrameContext)
  return (
    <TopBar always>
      <div className="bar-name" />
      {!menuBeside && (
        <>
          <button className="round" aria-label={t('posts.search.title')} onClick={openSearch}>
            <Search />
          </button>
          <NewPost category={category} className="round write" label={t('posts.new')}>
            <PenLine />
          </NewPost>
        </>
      )}
    </TopBar>
  )
}
