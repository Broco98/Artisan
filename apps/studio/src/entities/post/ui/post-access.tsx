import { Globe, LockKeyhole } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PostState } from '@/shared/api'
import './post-access.css'

export type Access = 'private' | 'public' | 'changed'

export function accessOf({ state, has_changes }: { state: PostState; has_changes: boolean }): Access {
  if (state !== 'public') return 'private'
  return has_changes ? 'changed' : 'public'
}

export function AccessSign({ access }: { access: Access }) {
  return (
    <span className={'access-icon ' + access} aria-hidden>
      <Drawing access={access} />
    </span>
  )
}

export function AccessIcon({ access }: { access: Access }) {
  const { t } = useTranslation()
  return (
    <span className={'access-icon ' + access} role="img" aria-label={t(`posts.access.${access}`)}>
      <Drawing access={access} />
    </span>
  )
}

export function PostAccess({ access }: { access: Access }) {
  const { t } = useTranslation()
  return (
    <span className="access">
      <AccessSign access={access} />
      <span className="name">{t(`posts.access.${access}`)}</span>
    </span>
  )
}

function Drawing({ access }: { access: Access }) {
  if (access === 'private') return <LockKeyhole />
  return (
    <>
      <Globe />
      {access === 'changed' && <span className="dot" />}
    </>
  )
}
