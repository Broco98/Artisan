import { CodeBlock } from '@tiptap/extension-code-block'
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useTranslation } from 'react-i18next'
import { Picker } from '@/shared/ui/picker'
import { codeHighlight } from './code-highlight'
import { CODE_LANGUAGES, isCodeLanguage } from '../config/code-languages'

export const CodeBlockWithLanguage = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView)
  },
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), codeHighlight(this.name)]
  },
})

function CodeBlockView({ node, updateAttributes, editor }: ReactNodeViewProps) {
  const { t } = useTranslation()
  const language = typeof node.attrs.language === 'string' ? node.attrs.language : ''
  const unlistedLanguage = language !== '' && !isCodeLanguage(language)
  const languages = unlistedLanguage ? [...CODE_LANGUAGES, language] : CODE_LANGUAGES

  return (
    <NodeViewWrapper className="code-block" data-code-block="">
      <div contentEditable={false} className="code-block-language" data-code-head="">
        <Picker
          label={t('postEdit.code.language')}
          value={language}
          options={[{ value: '', name: t('postEdit.code.plain') }, ...languages.map((name) => ({ value: name, name }))]}
          onChange={(chosen) => updateAttributes({ language: chosen || null })}
          disabled={!editor.isEditable}
          className="language-pick"
        />
      </div>
      <pre>
        <NodeViewContent<'code'> as="code" />
      </pre>
    </NodeViewWrapper>
  )
}
