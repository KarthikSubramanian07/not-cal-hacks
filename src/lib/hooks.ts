import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function watchReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Tracks the OS "reduce motion" preference and keeps tracking it, so toggling
 * the setting takes effect without a reload. The prerendered page cannot know
 * the preference, so hydration starts from false to match it, then corrects.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    watchReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  )
}

/**
 * Debounce that always calls the latest callback, never a stale closure.
 *
 * `flush` makes a waiting call now and `cancel` drops it. Unmounting drops it
 * too, unless `flushOnUnmount` says the call is worth keeping.
 */
export function useDebouncedCallback<A extends unknown[]>(
  callback: (...args: A) => void,
  delay: number,
  { flushOnUnmount = false } = {},
) {
  const latest = useRef(callback)
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; args: A } | null>(null)

  useEffect(() => {
    latest.current = callback
  }, [callback])

  const cancel = useCallback(() => {
    if (waiting.current) clearTimeout(waiting.current.timer)
    waiting.current = null
  }, [])

  const flush = useCallback(() => {
    const args = waiting.current?.args
    cancel()
    if (args) latest.current(...args)
  }, [cancel])

  const call = useCallback(
    (...args: A) => {
      cancel()
      waiting.current = { args, timer: setTimeout(flush, delay) }
    },
    [cancel, flush, delay],
  )

  useEffect(() => (flushOnUnmount ? flush : cancel), [flushOnUnmount, flush, cancel])

  return { call, flush, cancel }
}

/** localStorage-backed state that degrades to in-memory when storage is blocked. */
export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initial
    try {
      const stored = window.localStorage.getItem(key)
      return stored === null ? initial : (JSON.parse(stored) as T)
    } catch {
      return initial
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Private browsing, or storage full. Not worth interrupting anyone over.
    }
  }, [key, value])

  return [value, setValue] as const
}

/** Fires once when an element first scrolls into view. */
export function useInView<T extends HTMLElement>(options?: IntersectionObserverInit) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || inView) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { rootMargin: '-10% 0px', ...options },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [inView, options])

  return [ref, inView] as const
}

/** Registers a global keyboard shortcut, skipping keystrokes aimed at inputs. */
export function useHotkey(
  combo: { key: string; meta?: boolean; shift?: boolean },
  handler: () => void,
  enabled = true,
) {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  }, [handler])

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable === true

      const wantsModifier = combo.meta === true
      const hasModifier = event.metaKey || event.ctrlKey
      if (wantsModifier !== hasModifier) return
      if ((combo.shift ?? false) !== event.shiftKey) return
      if (event.key.toLowerCase() !== combo.key.toLowerCase()) return
      // Plain keys are ignored while typing; chorded ones still fire, which is
      // what makes Cmd+Enter work from inside the comment box.
      if (typing && !wantsModifier) return

      event.preventDefault()
      latest.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [combo.key, combo.meta, combo.shift, enabled])
}

const noSubscription = () => () => {}

/**
 * False while React hydrates prerendered HTML (and on the server), true once
 * the page is live. A component that shows client-only state, such as the
 * session, can render its prerendered form until this turns true, so React
 * adopts the markup instead of discarding it.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
}
