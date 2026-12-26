import { offset, type ComputePositionConfig } from '@floating-ui/dom'
import type { JSONContent } from '@tiptap/core'
import { DragHandle } from '@tiptap/extension-drag-handle-react'
import { EditorContent, useEditor } from '@tiptap/react'
import { GripVertical, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { imageErrorMessage } from '@/features/image-upload'
import { fitsExtensions } from '@/shared/lib/fits-extensions'
import { writtenDocSince } from '@/shared/lib/written-doc'
import { BlockMenu } from './block-menu'
import './editor.css'
import { firstLineOf } from './first-line'
import { postExtensions } from './post-extensions'
import { Toolbar } from './toolbar'

const HANDLE_GAP = 6
const besideFirstLine: Partial<ComputePositionConfig> = {
  placement: 'left',
  middleware: [offset(() => (window.matchMedia('(hover: hover)').matches ? HANDLE_GAP : 0))],
}

interface PostEditorProps {
  initialContent: JSONContent
  onChange: (doc: JSONContent) => void
  trackUpload: () => () => void
  children: ReactNode
}

export function PostEditor({ initialContent, onChange, trackUpload, children }: PostEditorProps) {
  const { t } = useTranslation()
  const placeholder = t('postEdit.bodyPlaceholder')
  const uploading = t('image.uploading')
  const label = t('postEdit.body')
  const [lastImageError, setLastImageError] = useState<unknown>(null)
  const hoveredBlock = useRef(0)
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
    <div className="artisan-editor">
      {initialContentFits && <Toolbar editor={editor} />}
      <main className="page sheet">
        {children}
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
        {initialContentFits && (
          <DragHandle
            editor={editor}
            className="block-handle"
            computePositionConfig={besideFirstLine}
            getReferencedVirtualElement={() => firstLineOf(editor, hoveredBlock.current)}
            onNodeChange={({ node, pos }) => {
              if (node) hoveredBlock.current = pos
            }}
          >
            <BlockMenu
              editor={editor}
              label={t('postEdit.addBelow')}
              className="block-add"
              position={() => hoveredBlock.current}
              onOpenChange={(open) => editor.commands.setMeta('lockDragHandle', open)}
            >
              <Plus />
            </BlockMenu>
            <div role="button" aria-label={t('postEdit.dragHandle')} title={t('postEdit.dragHandle')} className="block-grip">
              <GripVertical aria-hidden />
            </div>
          </DragHandle>
        )}
        <EditorContent editor={editor} className="relative" />
      </main>
    </div>
  )
}
