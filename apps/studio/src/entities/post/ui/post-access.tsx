import { Globe, LockKeyhole, PencilLine } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PostState } from '@/shared/api'
import './post-access.css'

export type Access = 'private' | 'public' | 'changed'

export function accessOf({ state, has_changes }: { state: PostState; has_changes: boolean }): Access {
  if (state !== 'public') return 'private'
  return has_changes ? 'changed' : 'public'
}

const signs = { private: LockKeyhole, public: Globe, changed: PencilLine }

export function PostAccess({ access }: { access: Access }) {
  const { t } = useTranslation()
  const Sign = signs[access]
  return (
    <span className="access">
      <Sign />
      {t(`posts.access.${access}`)}
    </span>
  )
}
