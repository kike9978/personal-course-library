import { useCallback, useEffect, useRef } from 'react'

const MAX_DEG = 12
/** How far the foil sheen slides, in % of its own size (it is twice the card). */
const SHEEN_TRAVEL = 50

function prefersReducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

/**
 * Pointer tilt for one element, built to stay cheap without GPU acceleration:
 * - writes `transform` inline on the element (and on its .tk-foil__sheen), never inherited
 *   custom properties, so a move does not restyle the element's subtree;
 * - measures the element once on pointerenter, not on every move (no forced layout);
 * - paints at most once per animation frame.
 * Does nothing when the system asks for reduced motion or for touch input.
 */
export function useTilt({ max = MAX_DEG } = {}) {
  const ref = useRef(null)
  const frame = useRef(0)
  const point = useRef(null)
  const rect = useRef(null)
  const sheen = useRef(null)

  const paint = useCallback(() => {
    frame.current = 0
    const el = ref.current
    if (!el) return
    const p = point.current
    if (!p) {
      el.removeAttribute('data-tilting')
      el.style.transform = ''
      if (sheen.current) sheen.current.style.transform = ''
      return
    }
    if (!el.hasAttribute('data-tilting')) el.setAttribute('data-tilting', '')
    const ry = (p.x - 0.5) * max * 2
    const rx = (0.5 - p.y) * max * 2
    el.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`
    if (sheen.current) {
      const tx = (0.5 - p.x) * SHEEN_TRAVEL
      const ty = (0.5 - p.y) * SHEEN_TRAVEL
      sheen.current.style.transform = `translate3d(${tx.toFixed(1)}%, ${ty.toFixed(1)}%, 0)`
    }
  }, [max])

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(paint)
  }, [paint])

  const measure = (el) => {
    rect.current = el.getBoundingClientRect()
    sheen.current = el.querySelector('.tk-foil__sheen')
  }

  const onPointerEnter = useCallback((event) => {
    if (event.pointerType === 'touch') return
    measure(event.currentTarget)
  }, [])

  const onPointerMove = useCallback(
    (event) => {
      if (event.pointerType === 'touch' || prefersReducedMotion()) return
      if (!rect.current) measure(event.currentTarget)
      const r = rect.current
      if (!r.width || !r.height) return
      point.current = {
        x: Math.min(1, Math.max(0, (event.clientX - r.left) / r.width)),
        y: Math.min(1, Math.max(0, (event.clientY - r.top) / r.height))
      }
      schedule()
    },
    [schedule]
  )

  const onPointerLeave = useCallback(() => {
    point.current = null
    rect.current = null
    schedule()
  }, [schedule])

  // A scroll moves the element under the pointer: measure again on the next move.
  useEffect(() => {
    const forget = () => {
      rect.current = null
    }
    window.addEventListener('scroll', forget, { capture: true, passive: true })
    return () => {
      window.removeEventListener('scroll', forget, { capture: true })
      cancelAnimationFrame(frame.current)
    }
  }, [])

  return { ref, onPointerEnter, onPointerMove, onPointerLeave }
}
