import { pageTransition } from '../../ui/pageTransition'

/**
 * The pages are each built around one glass card. Moving between them, by a link or by Back, that card stays: it changes
 * size and place and its contents change (shared/ui/pageTransition.ts, shell morph). Every page change goes through
 * `changePage` below, so a new page only needs its card named here.
 *
 * Customer: analytics comes first in a space's page when it is shown (the floors are then hidden but still in the page);
 * otherwise the first floor. On Spaces (and on a person's page, the same cards) it is the first space's card (not a
 * loading skeleton, which is a div, not a link). Team: the page's one window (Queue, Users, a customer, a request), the
 * first Analytics card. A window counts only once its contents are in (no skeleton inside), so the card takes the size of
 * what it will hold and does not jump when the data lands.
 */
export const PAGE_CARD = '.route-content :is(.sections > .analytics, .sections:not(.is-analytics) > section.area:not(.area--skeleton), .delivered > :first-child, a.spaces-card, .learn-lesson, .newspace-panel, main > :is(.q-window, .desk-window, .rq-window):not(:has([aria-busy="true"])), .admin-analytics > .analytics)'

/** Pages that have such a card. Others get the plain rise, so a page without a card is never waited on. */
const CARD_PAGES = [/^\/spaces$/, /^\/spaces\/new$/, /^\/spaces\/\d+(\/[^/]*)?$/, /^\/learn$/,
 /^\/review(\/\d+)?$/, /^\/users$/, /^\/analytics$/, /^\/organizations\/\d+(\/(people|projects)\/\d+)?$/]

export const hasPageCard = (path: string) => CARD_PAGES.some(page => page.test(path))

/**
 * Changes the page (`go`) to `path`: the card on this page grows or shrinks into the card on the next one when both have
 * one; otherwise the page just rises in. `kind` is the plain motion (close for Back).
 */
export function changePage(go: () => void, path: string | null, kind: 'page' | 'close' = 'page') {
 const card = document.querySelector(PAGE_CARD)
 if (card && path && hasPageCard(path.split(/[?#]/)[0])) pageTransition(go, { kind: 'card', morph: { from: card, to: PAGE_CARD, shell: true } })
 else pageTransition(go, { kind })
}

/** Where each page in this tab's history was opened from (by its router key), so Back knows which page it goes to. */
const cameFrom = new Map<string, string>()
let lastPath: string | null = null
export function notePage(key: string, path: string) {
 if (!cameFrom.has(key) && lastPath !== null && lastPath !== path) cameFrom.set(key, lastPath)
 lastPath = path
}
export const previousPage = (key: string) => cameFrom.get(key) ?? null
