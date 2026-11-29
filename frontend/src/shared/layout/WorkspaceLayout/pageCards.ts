/**
 * The customer's pages are each built around one glass card. Moving between them, that card stays: it changes size and
 * place a little and its contents change (shared/ui/pageTransition.ts, shell morph). This names each page's card.
 *
 * Analytics comes first in a space's page when it is shown (the floors are then hidden but still in the page); otherwise
 * the first floor. On Spaces it is the first space's card (not a loading skeleton, which is a div, not a link).
 */
export const PAGE_CARD = '.route-content :is(.sections > .analytics, .sections:not(.is-analytics) > section.area:not(.area--skeleton), .delivered > :first-child, a.spaces-card, .learn-lesson, .newspace-panel)'

/** Pages that have such a card. Others get the plain rise, so a page without a card is never waited on. */
const CARD_PAGES = [/^\/spaces$/, /^\/spaces\/new$/, /^\/spaces\/\d+(\/[^/]*)?$/, /^\/learn$/]

export const hasPageCard = (path: string) => CARD_PAGES.some(page => page.test(path))
