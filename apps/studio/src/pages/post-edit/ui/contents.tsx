import { useEditorState, type Editor } from '@tiptap/react'
import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const LEAST_SECTIONS = 2
const MOST_FOLDED_SECTIONS = 12
const BOTTOM_SLACK_PX = 4
const PASSED_LINE_SLACK_PX = 8

interface Section {
  pos: number
  title: string
  isTop: boolean
  indented: boolean
}

function sectionsOf(editor: Editor): Section[] {
  const sections: Section[] = []
  editor.state.doc.forEach((node, pos) => {
    const title = node.textContent.trim()
    if (node.type.name !== 'heading' || node.attrs.level > 2 || !title) return
    const isTop = node.attrs.level === 1
    sections.push({ pos, title, isTop, indented: !isTop && sections.some((section) => section.isTop) })
  })
  return sections.length < LEAST_SECTIONS ? [] : sections
}

function useSections(editor: Editor) {
  return useEditorState({ editor, selector: ({ editor }) => sectionsOf(editor) })
}

function useReadingSection(editor: Editor, sections: Section[]) {
  const [reading, setReading] = useState<number>()
  useEffect(() => {
    const show = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const atBottom = scrollable > 0 && window.scrollY >= scrollable - BOTTOM_SLACK_PX
      const passed = sections.filter(({ pos }) => {
        const heading = editor.view.nodeDOM(pos)
        if (!(heading instanceof HTMLElement)) return false
        const line = parseFloat(getComputedStyle(heading).scrollMarginTop) + PASSED_LINE_SLACK_PX
        return heading.getBoundingClientRect().top < (atBottom ? window.innerHeight : line)
      })
      setReading(passed.at(-1)?.pos)
    }
    show()
    window.addEventListener('scroll', show, { passive: true })
    window.addEventListener('resize', show)
    return () => {
      window.removeEventListener('scroll', show)
      window.removeEventListener('resize', show)
    }
  }, [editor, sections])
  return reading
}

function Sections({
  editor,
  sections,
  reading,
  went,
}: {
  editor: Editor
  sections: Section[]
  reading?: number
  went?: () => void
}) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('postEdit.contents')}>
      {sections.map(({ pos, title, indented }) => (
        <button
          key={pos}
          type="button"
          className={indented ? 'deep' : undefined}
          title={title}
          aria-current={reading === pos ? 'location' : undefined}
          onClick={() => {
            went?.()
            const heading = editor.view.nodeDOM(pos)
            if (heading instanceof HTMLElement) heading.scrollIntoView()
          }}
        >
          {title}
        </button>
      ))}
    </nav>
  )
}

export function ContentsFold({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const fold = useRef<HTMLDetailsElement>(null)
  const sections = useSections(editor)
  const tops = sections.filter((section) => section.isTop)
  const shown = sections.length > MOST_FOLDED_SECTIONS && tops.length >= LEAST_SECTIONS ? tops : sections
  if (shown.length === 0) return null
  return (
    <details className="contents-fold" ref={fold}>
      <summary>
        {t('postEdit.contents')} <span className="count">{shown.length}</span>
        <ChevronDown />
      </summary>
      <Sections editor={editor} sections={shown} went={() => fold.current?.removeAttribute('open')} />
    </details>
  )
}

export function ContentsList({ editor }: { editor: Editor }) {
  const sections = useSections(editor)
  const reading = useReadingSection(editor, sections)
  return (
    <aside className="contents">
      {sections.length > 0 && <Sections editor={editor} sections={sections} reading={reading} />}
    </aside>
  )
}
