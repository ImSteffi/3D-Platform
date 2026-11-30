import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

/**
 * Page changes as one continuous motion (the View Transitions API: Chrome, Edge, Brave, Safari 18+; elsewhere the page just changes).
 *
 * The old page is held on screen while the new one renders. When `waitFor` is given, it is held until that element exists
 * (the new page's data has come in), so the motion lands on the real content and not on a loading skeleton.
 *
 * `morph` names one element on each side: the first grows (or shrinks) into the second, like a card opening into its page.
 * `kind` lets the CSS pick the motion (html[data-vt="login"] and so on). swap: a view changing inside one page (floors ⇄ analytics).
 */
export type PageTransition = {
 kind?: 'page' | 'login' | 'logout' | 'open' | 'close' | 'swap' | 'card'
 /** CSS selector of an element on the new page to wait for (at most WAIT_MS). */
 waitFor?: string
 /** The element on the old page, and a selector for its counterpart on the new page. */
 morph?: { from: Element | null; to: string; shell?: boolean }
}

const WAIT_MS = 900
const MORPH = 'vt-morph'

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => Promise<void> | void) => { finished: Promise<void> } }

/**
 * Resolves with the first element matching `selector` that belongs to the new page, or null after `ms`.
 * `old`: the page being left. The router may swap pages a moment after the navigation call, so until then the old page is
 * still there, and its own card would match: it is skipped, or the card would morph into itself.
 */
function appear(selector: string, ms: number, old: Element | null = null): Promise<Element | null> {
 const pick = () => Array.from(document.querySelectorAll(selector)).find(element => !old?.contains(element)) ?? null
 const found = pick()
 if (found) return Promise.resolve(found)
 return new Promise(resolve => {
  const observer = new MutationObserver(() => {
   const element = pick()
   if (element) { observer.disconnect(); window.clearTimeout(timer); resolve(element) }
  })
  const timer = window.setTimeout(() => { observer.disconnect(); resolve(null) }, ms)
  observer.observe(document.body, { childList: true, subtree: true })
 })
}

/**
 * The card's glass, standing in for it on screen while the old page is captured. The card is bare then (its glass is
 * drawn on the transition layer instead), and the browser shows that frame: without this the card blinked to its bare
 * contents for one frame at the start of every card transition. Its own name keeps it out of the card's snapshot, and
 * the CSS hides it on the transition layer.
 */
function standIn(card: HTMLElement) {
 const look = getComputedStyle(card)
 const box = card.getBoundingClientRect()
 const glass = document.createElement('span')
 glass.className = 'vt-standin'
 glass.setAttribute('aria-hidden', 'true')
 Object.assign(glass.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: look.borderRadius })
 card.prepend(glass)
}

/**
 * Gives an element its own name and card back. Its card returns at once: a card that eases its background in (the
 * space cards do) would otherwise show bare for a moment after the transition, which reads as a flash.
 */
function release(element: HTMLElement) {
 element.style.viewTransitionName = ''
 element.querySelector(':scope > .vt-standin')?.remove()
 if (!element.classList.contains('vt-shell')) return
 element.style.transition = 'none'
 element.classList.remove('vt-shell')
 void element.offsetWidth
 element.style.transition = ''
}

let running = false
const listeners = new Set<() => void>()
function setRunning(value: boolean) { running = value; for (const listener of listeners) listener() }

/**
 * False while a page transition runs, true once it is over. Heavy contents (a 3D viewer's frame) wait for it: started
 * during the motion they hold up the main thread and the card stutters on its way.
 */
export function useTransitionSettled() {
 return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => !running, () => true)
}

/** The newest transition; an older one's clean-up must not clear a newer one's kind. */
let latest = 0
/** Longest CSS entrance keyed on data-vt (login: 300ms delay + 560ms). */
const SETTLE_MS = 900

/** Runs `update` (a navigation) inside a view transition. */
export function pageTransition(update: () => void, { kind = 'page', waitFor, morph }: PageTransition = {}) {
 const doc = document as ViewTransitionDocument
 if (!doc.startViewTransition || running || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { update(); return }
 const root = document.documentElement
 const named: HTMLElement[] = []
 const name = (element: Element | null, onScreen = false) => {
  if (!(element instanceof HTMLElement)) return
  element.style.viewTransitionName = MORPH
  // shell: both sides are the same glass card. The card is then drawn once, on the transition layer, and only resizes;
  // the snapshots carry just the contents, which cross-fade inside it. The old card is still on screen while it is
  // captured, so its glass stands in for it there.
  if (morph?.shell && onScreen) standIn(element)
  if (morph?.shell) element.classList.add('vt-shell')
  named.push(element)
 }
 setRunning(true)
 const token = ++latest
 const from = morph?.from ?? null
 // A change of view inside one page (swap) keeps the page; any other change replaces it, and the old page is skipped
 // while looking for the new one's elements.
 const oldPage = kind === 'swap' ? null : document.querySelector('.route-content, .login-page')
 // The old page fades out while the card moves (the page's own cross-fade, see ::view-transition-group(root)): nothing waits.
 name(from, true)
 const transition = doc.startViewTransition(async () => {
  // The old page is captured by now. The old element's name comes off before the new one gets it (one element per name),
  // and the kind is set only now, so the CSS that brings the new page in does not touch the old one before it is captured.
  for (const element of named.splice(0)) release(element)
  root.dataset.vt = kind
  flushSync(update)
  const target = morph ? await appear(morph.to, WAIT_MS, kind === 'swap' ? from : oldPage) : null
  if (waitFor) await appear(waitFor, WAIT_MS, oldPage)
  if (morph) name(target)
  // One card, whatever happens to it: it travels into the new card, or (no card on the new page) it fades away where it
  // is, or (no card on the old page) the new one grows in. The CSS picks the motion from data-vt-card.
  root.dataset.vtCard = from && target ? 'move' : from ? 'leave' : target ? 'enter' : 'none'
  // Marks where the morph landed, so the CSS that brings the rest of the page in leaves this one element alone.
  if (target instanceof HTMLElement) target.dataset.vtLanded = ''
 })
 transition.finished.finally(() => {
  for (const element of named.splice(0)) release(element)
  delete root.dataset.vtCard
  setRunning(false)
  // The live page is still rising in (plain CSS keyed on data-vt), so the kind stays until that is done.
  window.setTimeout(() => { if (token === latest) delete root.dataset.vt }, SETTLE_MS)
 })
}
