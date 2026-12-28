export function BlogMark({ name, picture }: { name: string; picture: string | null }) {
  if (picture) return <img className="mark" src={picture} alt="" />
  const [initial = ''] = name.trim()
  return (
    <span className="mark" aria-hidden="true">
      {initial.toUpperCase()}
    </span>
  )
}
