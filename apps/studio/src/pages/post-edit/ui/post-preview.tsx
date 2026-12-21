import { useQuery } from '@tanstack/react-query'
import { Monitor, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { meQuery } from '@/entities/owner'
import { previewPost } from '@/entities/post'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import { errorMessage } from '@/shared/lib/error-message'
import type { Draft } from '../model/use-post-editing'

export function PostPreview({
  post,
  path,
  close,
  publish,
}: {
  post: Draft
  path?: string
  close: () => void
  publish: () => void
}) {
  const [phone, setPhone] = useState(false)
  const owner = useQuery(meQuery)
  const preview = useQuery({
    queryKey: ['posts', 'preview', post.body],
    queryFn: () => previewPost(post.body),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  return (
    <StudioDialog wide title="독자 미리보기" close={close}>
      <div className="row previewModes">
        <div className="views">
          <button
            className={'icon ' + (!phone ? 'active' : '')}
            aria-label="데스크톱 너비"
            onClick={() => setPhone(false)}
          >
            <Monitor />
          </button>
          <button className={'icon ' + (phone ? 'active' : '')} aria-label="휴대폰 너비" onClick={() => setPhone(true)}>
            <Smartphone />
          </button>
        </div>
        <button className="primary" onClick={publish} disabled={!preview.data}>
          발행하기
        </button>
      </div>
      <div className="scroll">
        {preview.isPending ? (
          <p>미리보기를 준비하고 있어요.</p>
        ) : preview.isError ? (
          <p role="alert">{errorMessage(preview.error)}</p>
        ) : (
          <article className={'paper artisan-editor ' + (phone ? 'phone' : '')}>
            {post.cover && <img src={post.cover} alt="" className="hero" />}
            <div className="meta">{path ?? '미분류'}</div>
            <h1>{post.title || '제목 없는 글'}</h1>
            <div className="byline">
              {owner.data?.blog_name} · {preview.data.reading_minutes}분 읽기
            </div>
            <div className="post-body" dangerouslySetInnerHTML={{ __html: preview.data.html }} />
          </article>
        )}
      </div>
    </StudioDialog>
  )
}
