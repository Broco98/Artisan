import { useTranslation } from 'react-i18next'
import type { Access } from '@/entities/post'
import { ReaderWords } from '@/features/see-as-reader'
import { Button } from '@/shared/ui/button'
import type { useReaderSight } from '../model/use-reader-sight'

export function ReaderChoice({
  sight: { seesEdited, setSeesEdited, justPublished },
  access,
  copy,
}: {
  sight: ReturnType<typeof useReaderSight>
  access: Access
  copy: () => Promise<void>
}) {
  const { t } = useTranslation()
  if (access === 'private') return <ReaderWords words={t('reader.private')} />
  if (access === 'changed')
    return (
      <ReaderWords words={t(seesEdited ? 'reader.seesEdited' : 'reader.seesPublished')}>
        <div className="reader-choice" role="group" aria-label={t('reader.choice')}>
          {[false, true].map((edited) => (
            <button key={String(edited)} type="button" aria-pressed={seesEdited === edited} onClick={() => setSeesEdited(edited)}>
              {t(edited ? 'reader.edited' : 'reader.published')}
            </button>
          ))}
        </div>
      </ReaderWords>
    )
  if (!justPublished) return <ReaderWords words={t('reader.seesPublished')} />
  return (
    <ReaderWords words={t('reader.done')}>
      <Button variant="secondary" size="sm" onClick={() => void copy()}>
        {t('postEdit.publish.copy')}
      </Button>
    </ReaderWords>
  )
}
