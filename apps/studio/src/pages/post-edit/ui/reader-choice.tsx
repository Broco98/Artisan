import { useTranslation } from 'react-i18next'
import type { Access } from '@/entities/post'
import { ReaderNote } from '@/features/see-as-reader'
import { Button } from '@/shared/ui/button'
import type { useReaderSight } from '../model/use-reader-sight'

export function ReaderChoice({
  sight: { seesEdited, setSeesEdited, justPublished },
  access,
  address,
  copy,
}: {
  sight: ReturnType<typeof useReaderSight>
  access: Access
  address: string | null
  copy: () => Promise<void>
}) {
  const { t } = useTranslation()
  if (access === 'private')
    return (
      <ReaderNote>
        <p>{t('reader.private')}</p>
      </ReaderNote>
    )
  if (access === 'changed')
    return (
      <ReaderNote>
        <p>{t(seesEdited ? 'reader.seesEdited' : 'reader.seesPublished')}</p>
        <div className="reader-choice" role="group" aria-label={t('reader.choice')}>
          {[false, true].map((edited) => (
            <button key={String(edited)} type="button" aria-pressed={seesEdited === edited} onClick={() => setSeesEdited(edited)}>
              {t(edited ? 'reader.edited' : 'reader.published')}
            </button>
          ))}
        </div>
      </ReaderNote>
    )
  if (!justPublished || !address) return null
  return (
    <ReaderNote>
      <p role="status" className="done">
        {t('reader.done')}
      </p>
      <a className="address-link" href={address} target="_blank" rel="noopener">
        {address}
      </a>
      <Button variant="ghost" size="sm" onClick={() => void copy()}>
        {t('postEdit.publish.copy')}
      </Button>
    </ReaderNote>
  )
}
