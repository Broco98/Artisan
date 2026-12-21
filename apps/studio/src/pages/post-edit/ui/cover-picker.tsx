import { useMutation } from '@tanstack/react-query'
import { Check, Upload } from 'lucide-react'
import { useRef } from 'react'
import { imageErrorMessage, uploadImage } from '@/features/image-upload'
import { StudioDialog } from '@/shared/ui/studio-dialog'
import type { Draft } from '../model/use-post-editing'

const presets = [
  ['sea', '바다'],
  ['lake', '호수'],
  ['sunset', '노을'],
  ['forest', '숲'],
]

export function CoverPicker({
  post,
  select,
  close,
}: {
  post: Draft
  select: (url: string | null) => void
  close: () => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const upload = useMutation({ mutationFn: uploadImage })
  const images = Array.from(
    new Set(
      post.body.content
        ?.filter((n) => n.type === 'figure' && typeof n.attrs?.src === 'string')
        .map((n) => String(n.attrs?.src)),
    ),
  )
  function option(url: string, name: string) {
    return (
      <button key={url} aria-label={name} aria-pressed={post.cover === url} onClick={() => select(url)}>
        <img src={url} alt="" className="print" />
        {url === post.cover && <Check />}
      </button>
    )
  }
  return (
    <StudioDialog title="글 표지" close={close}>
      <div className="covers">{presets.map(([file, name]) => option('/covers/' + file + '.svg', name))}</div>
      {images.length > 0 && (
        <>
          <h3>본문 이미지</h3>
          <div className="covers">{images.map((url, i) => option(url, '본문 이미지 ' + (i + 1)))}</div>
        </>
      )}
      <input
        type="file"
        hidden
        ref={picker}
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) upload.mutate(file, { onSuccess: (image) => select(image.url) })
          event.target.value = ''
        }}
      />
      {upload.isError && <p role="alert">{imageErrorMessage(upload.error)}</p>}
      <div className="row space">
        <button disabled={upload.isPending} onClick={() => picker.current?.click()}>
          <Upload />
          {upload.isPending ? '올리는 중…' : '내 그림 고르기'}
        </button>
        <button onClick={() => select(null)}>표지 없애기</button>
      </div>
    </StudioDialog>
  )
}
