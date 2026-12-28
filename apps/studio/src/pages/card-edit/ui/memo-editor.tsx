import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { ImagePlus } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { imageErrorMessage, imagePosition, uploadImages } from '@/features/image-upload'
import { fitsExtensions } from '@/shared/lib/fits-extensions'
import { writtenDocSince } from '@/shared/lib/written-doc'
import { Button } from '@/shared/ui/button'
import './memo.css'
import { memoExtensions, memoImage } from './memo'

interface MemoEditorProps {
  initialContent: JSONContent
  onChange: (doc: JSONContent) => void
  autoFocus?: boolean
}

export function MemoEditor({ initialContent, onChange, autoFocus = false }: MemoEditorProps) {
  const { t } = useTranslation()
  const placeholder = t('cardEdit.memoPlaceholder')
  const uploading = t('image.uploading')
  const label = t('cardEdit.memo')
  const extensions = useMemo(() => memoExtensions({ placeholder, uploading }), [placeholder, uploading])
  const [initialContentFits] = useState(() => fitsExtensions(extensions, initialContent))
  const [writtenDoc] = useState(() => writtenDocSince(initialContent))
  const everFocused = useRef(autoFocus)
  const fileInput = useRef<HTMLInputElement>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const editor = useEditor({
    extensions,
    content: initialContent,
    editable: initialContentFits,
    autofocus: autoFocus && initialContentFits ? 'end' : false,
    onUpdate: (update) => {
      const written = initialContentFits ? writtenDoc(update) : null
      if (written) onChange(written)
    },
    onFocus: () => {
      everFocused.current = true
    },
    editorProps: { attributes: { 'aria-label': label, 'aria-multiline': 'true', role: 'textbox' } },
  })

  if (!initialContentFits) {
    return (
      <div className="flex flex-col gap-2">
        <p role="alert" className="text-destructive">
          {t('cardEdit.unknownContent')}
        </p>
        <EditorContent editor={editor} className="artisan-memo" />
      </div>
    )
  }

  function addImages(files: File[]) {
    if (files.length === 0) return
    setImageError(null)
    void uploadImages(editor, files, {
      at: imagePosition(editor.state, { atEnd: !everFocused.current }),
      node: memoImage,
      onError: (e) => setImageError(imageErrorMessage(e)),
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
          <ImagePlus />
          {t('cardEdit.image.add')}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            addImages(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>
      {imageError && (
        <p role="alert" className="text-destructive">
          {imageError}
        </p>
      )}
      <EditorContent editor={editor} className="artisan-memo" />
    </div>
  )
}
