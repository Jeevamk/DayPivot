import { useEffect } from 'react'
import { useData } from '../store/useData'

/** Resolves the theme setting to `data-mode` on <html>. */
export function useTheme() {
  const theme = useData((s) => s.settings.theme)
  useEffect(() => {
    const root = document.documentElement
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const host = root.dataset.theme // set by some hosts that embed the page
      const system = host === 'dark' || host === 'light' ? host : mq.matches ? 'dark' : 'light'
      const mode = theme === 'system' ? system : theme
      if (root.dataset.mode !== mode) root.dataset.mode = mode
    }
    apply()
    mq.addEventListener('change', apply)
    const mo = new MutationObserver(apply)
    mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { mq.removeEventListener('change', apply); mo.disconnect() }
  }, [theme])
}
