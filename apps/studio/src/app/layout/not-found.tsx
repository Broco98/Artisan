import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { StudioBar } from '@/widgets/studio-bar'

export function NotFound() {
  const { t } = useTranslation()
  return (
    <>
      <StudioBar forReader={false} />
      <main className="page flex flex-col items-start gap-4">
        <p role="alert" className="text-destructive">
          {t('admin.notFound')}
        </p>
        <Button variant="outline" asChild>
          <Link to="/posts">{t('admin.toPosts')}</Link>
        </Button>
      </main>
    </>
  )
}
