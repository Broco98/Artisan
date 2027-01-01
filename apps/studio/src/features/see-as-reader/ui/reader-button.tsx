import { Eye } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { READER_SHORTCUT } from '../lib/reader-key'
import { isPage, useReader } from '../model/reader'
import './reader.css'

export function ReaderButton() {
  const { t } = useTranslation()
  const { postSight, open } = useReader()
  return (
    <Button
      variant="ghost"
      className="reader-button"
      title={`${t('reader.open')} ${READER_SHORTCUT}`}
      disabled={!isPage(postSight) && postSight !== 'preparing'}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => open('post')}
    >
      <Eye />
      <span className="name">{t('reader.open')}</span>
    </Button>
  )
}
