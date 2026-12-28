import { useEffect, useState } from 'react'

/** Current time, refreshed every `every` ms and when the tab becomes visible. */
export function useNow(every = 15_000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const t = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [every])
  return now
}
