import { useEffect, type RefObject } from 'react'

/** Past the edge the strip gives way less the further it goes, like a rubber band (the iOS formula). */
function resist(over: number, size: number): number {
 const sign = Math.sign(over)
 return sign * (1 - 1 / (Math.abs(over) * .55 / size + 1)) * size
}

/**
 * A horizontal strip that scrolls with the mouse too: drag it, or scroll sideways (trackpad, Shift + wheel).
 * Past either end it stretches with resistance and springs back on release, instead of stopping dead.
 * Touch is left to the browser, which already scrolls (and on iPhone bounces) on its own.
 * `on`: whether the strip is on the page now (it may mount later).
 */
export function useRubberBand(ref: RefObject<HTMLElement | null>, on = true) {
 useEffect(() => {
  const strip = ref.current
  if (!on || !strip) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let stretch = 0
  let spring: Animation | null = null
  let wheelTimer = 0
  const set = (value: number) => { stretch = value; strip.style.transform = value ? `translateX(${value}px)` : '' }
  const release = () => {
   if (!stretch) return
   const from = stretch
   set(0)
   spring?.cancel()
   spring = strip.animate([{ transform: `translateX(${from}px)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'cubic-bezier(.22, 1.2, .36, 1)' })
  }
  const max = () => strip.scrollWidth - strip.clientWidth

  // Mouse drag: scroll by the pointer; the part past the end becomes stretch.
  let start: { x: number; scroll: number } | null = null
  let moved = false
  const onDown = (event: PointerEvent) => {
   if (event.pointerType !== 'mouse' || event.button !== 0 || max() <= 0) return
   start = { x: event.clientX, scroll: strip.scrollLeft }
   moved = false
  }
  const onMove = (event: PointerEvent) => {
   if (!start) return
   const dx = event.clientX - start.x
   if (!moved && Math.abs(dx) < 5) return
   if (!moved) { moved = true; strip.setPointerCapture(event.pointerId); strip.style.cursor = 'grabbing'; strip.style.scrollBehavior = 'auto' }
   const wanted = start.scroll - dx
   strip.scrollLeft = Math.min(Math.max(wanted, 0), max())
   if (!calm) set(wanted < 0 ? resist(-wanted, strip.clientWidth) : wanted > max() ? resist(max() - wanted, strip.clientWidth) : 0)
  }
  const onUp = () => {
   if (!start) return
   start = null
   strip.style.cursor = ''
   strip.style.scrollBehavior = ''
   release()
  }
  // A drag is not a click on the photo it ended over.
  const onClick = (event: MouseEvent) => { if (moved) { event.preventDefault(); event.stopPropagation(); moved = false } }

  // Sideways wheel at an end: stretch a little, spring back once the wheel stops.
  const onWheel = (event: WheelEvent) => {
   if (calm) return
   const dx = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0
   if (!dx) return
   const atStart = strip.scrollLeft <= 0 && dx < 0
   const atEnd = strip.scrollLeft >= max() - 1 && dx > 0
   if (!atStart && !atEnd) return
   event.preventDefault()
   const raw = stretch === 0 ? 0 : Math.sign(stretch) * strip.clientWidth / .55 * (1 / (1 - Math.abs(stretch) / strip.clientWidth) - 1)
   set(resist(raw - dx, strip.clientWidth))
   window.clearTimeout(wheelTimer)
   wheelTimer = window.setTimeout(release, 120)
  }

  strip.addEventListener('pointerdown', onDown)
  strip.addEventListener('pointermove', onMove)
  strip.addEventListener('pointerup', onUp)
  strip.addEventListener('pointercancel', onUp)
  strip.addEventListener('click', onClick, true)
  strip.addEventListener('wheel', onWheel, { passive: false })
  return () => {
   strip.removeEventListener('pointerdown', onDown)
   strip.removeEventListener('pointermove', onMove)
   strip.removeEventListener('pointerup', onUp)
   strip.removeEventListener('pointercancel', onUp)
   strip.removeEventListener('click', onClick, true)
   strip.removeEventListener('wheel', onWheel)
   window.clearTimeout(wheelTimer)
   spring?.cancel()
   strip.style.transform = ''
  }
 }, [ref, on])
}
