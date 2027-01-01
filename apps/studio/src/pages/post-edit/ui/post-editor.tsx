import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { imageErrorMessage } from '@/features/image-upload'
import { fitsExtensions } from '@/shared/lib/fits-extensions'
import { writtenDocSince } from '@/shared/lib/written-doc'
import { BlockHandle } from './block-handle'
import { ContentsFold, ContentsList } from './contents'
import './editor.css'
import { postExtensions } from './post-extensions'
import { TableHandles } from './table-handles'
import { Toolbar } from './toolbar'

interface PostEditorProps {
  initialContent: JSONContent
  onChange: (doc: JSONContent) => void
  trackUpload: () => () => void
  locked: boolean
  children: ReactNode
}

export function PostEditor({ initialContent, onChange, trackUpload, locked, children }: PostEditorProps) {
  const { t } = useTranslation()
  const placeholder = t('postEdit.bodyPlaceholder')
  const uploading = t('image.uploading')
  const label = t('postEdit.body')
  const [lastImageError, setLastImageError] = useState<unknown>(null)
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const extensions = useMemo(
    () =>
      postExtensions({
        placeholder,
        images: {
          uploading,
          onStart: () => {
            setLastImageError(null)
            return trackUpload()
          },
          onError: setLastImageError,
        },
      }),
    [placeholder, uploading, trackUpload],
  )
  const [initialContentFits] = useState(() => fitsExtensions(extensions, initialContent))
  const [writtenDoc] = useState(() => writtenDocSince(initialContent))
  const editor = useEditor({
    extensions,
    content: initialContent,
    editable: initialContentFits,
    onUpdate: (update) => {
      const written = initialContentFits ? writtenDoc(update) : null
      if (written) onChange(written)
    },
    editorProps: { attributes: { 'aria-label': label, 'aria-multiline': 'true', role: 'textbox', class: 'post-body' } },
  })

  return (
    <div ref={setArea} className="artisan-editor" inert={locked}>
      {initialContentFits && <Toolbar editor={editor} />}
      <main className="page sheet">
        <div className="paper">
          {children}
          <ContentsFold editor={editor} />
          {!initialContentFits && (
            <p role="alert" className="mt-4 text-destructive">
              {t('postEdit.unknownContent')}
            </p>
          )}
          {lastImageError !== null && (
            <p role="alert" className="mt-4 text-destructive">
              {imageErrorMessage(lastImageError)}
            </p>
          )}
          <div className="relative">
            <EditorContent editor={editor} />
            {initialContentFits && (
              <>
                <BlockHandle editor={editor} area={area} />
                <TableHandles editor={editor} area={area} />
              </>
            )}
          </div>
        </div>
        <ContentsList editor={editor} />
      </main>
    </div>
  )
}
