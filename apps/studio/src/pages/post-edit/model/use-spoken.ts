import { useEffect, useRef, useState } from 'react'

export function useSpoken({
  state,
  trouble,
  savedCount,
}: {
  state: string
  trouble: string | null
  savedCount: number
}): string {
  const [spoken, speak] = useState('')
  const lastState = useRef(state)
  const lastSavedCount = useRef(savedCount)
  useEffect(() => {
    const changed = state !== lastState.current
    const saved = savedCount !== lastSavedCount.current
    lastState.current = state
    lastSavedCount.current = savedCount
    const news = [changed ? state : null, trouble].filter((words) => words !== null)
    if (news.length > 0) speak(news.join('. '))
    else if (saved) speak((now) => (now === state ? now : ''))
  }, [state, trouble, savedCount])
  return spoken
}
