import { useTranslation } from 'react-i18next'
import type { CategoryTreeNode } from '@/shared/api'
import { quotedObject, quotedTopic } from '@/shared/lib/korean'
import { AskDialog, type Question } from '@/shared/ui/ask-dialog'

export function DeleteCategory({
  node,
  remove,
  close,
}: {
  node: CategoryTreeNode | null
  remove: (node: CategoryTreeNode) => void
  close: () => void
}) {
  const { t } = useTranslation()
  function question({ name, children, published, count }: CategoryTreeNode): Question {
    if (children.length > 0 || published > 0)
      return {
        title: t('categories.delete.notYet', { what: quotedTopic(name) }),
        lines: [
          children.length > 0
            ? t('categories.delete.hasChildren')
            : t('categories.delete.hasPublic', { count: published }),
        ],
      }
    return {
      title: t('categories.delete.title', { what: quotedObject(name) }),
      lines: [
        count > 0 ? t('categories.delete.keepsPosts', { count }) : t('categories.delete.noPosts'),
        t('categories.delete.forever'),
      ],
      yes: t('categories.delete.button'),
      danger: true,
      done: () => node && remove(node),
    }
  }
  return <AskDialog question={node && question(node)} close={close} />
}
