import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { applyAccentTokens } from '../lib/accent'

export type ThemeChoice = 'system' | 'light' | 'dark'

const KEY = 'knt.theme'

type Ctx = { choice: ThemeChoice; setChoice: (c: ThemeChoice) => void; resolved: 'light' | 'dark' }
const ThemeCtx = createContext<Ctx>({ choice: 'system', setChoice: () => {}, resolved: 'light' })

function systemDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => (localStorage.getItem(KEY) as ThemeChoice) || 'system')
  const [sysDark, setSysDark] = useState(systemDark)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e: MediaQueryListEvent) => setSysDark(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const resolved: 'light' | 'dark' = choice === 'system' ? (sysDark ? 'dark' : 'light') : choice

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.documentElement.style.colorScheme = resolved
    // The brand accent has to be re-derived for the new background, or a dark
    // brand colour stays unreadable on the dark theme.
    applyAccentTokens()
  }, [resolved])

  const setChoice = (c: ThemeChoice) => {
    localStorage.setItem(KEY, c)
    setChoiceState(c)
  }

  return <ThemeCtx.Provider value={{ choice, setChoice, resolved }}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
