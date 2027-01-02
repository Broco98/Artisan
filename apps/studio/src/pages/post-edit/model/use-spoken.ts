import { useEffect, useRef, useState } from 'react'

export function useSpoken({ state, trouble, saved }: { state: string; trouble: string | null; saved: boolean }): string {
  const [spoken, speak] = useState('')
  const lastState = useRef(state)
  useEffect(() => {
    const changed = state !== lastState.current
    lastState.current = state
    const news = [changed ? state : null, trouble].filter((words) => words !== null)
    if (news.length > 0) speak(news.join('. '))
    else if (saved) speak((now) => (now === state ? now : ''))
  }, [state, trouble, saved])
  return spoken
}
