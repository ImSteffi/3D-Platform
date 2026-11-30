import type { MouseEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import Icon from '../Icon/Icon'
import { pageTransition } from '../pageTransition'
import { changePage, previousPage } from '../../layout/WorkspaceLayout/pageCards'

type Props = {
 to: string
 children?: ReactNode
 className?: string
 /**
  * The page shrinks back into what it opened from: `from` on this page, `to` on the page going back to (a space's card).
  * backOnly: only when this page was opened from that card (going back to it); `to` and other pages have none.
  * Without it, Back moves the page's card into the next page's card like any page change (pageCards.ts).
  */
 morph?: { from: string; to: string; backOnly?: boolean }
}

/** Goes back to the page you came from. `to` is only used when the page was opened directly (no history in the app). */
export default function BackLink({ to, children = 'Back', className = 'desk-back', morph }: Props) {
 const navigate = useNavigate()
 const location = useLocation()
 const hasHistory = location.key !== 'default'
 function onClick(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
  event.preventDefault()
  const go = () => { if (hasHistory) navigate(-1); else navigate(to) }
  const fromCard = hasHistory && (location.state as { fromCard?: boolean } | null)?.fromCard === true
  if (morph && (!morph.backOnly || fromCard)) { pageTransition(go, { kind: 'close', morph: { from: document.querySelector(morph.from), to: morph.to, shell: true } }); return }
  changePage(go, hasHistory ? previousPage(location.key) : to, 'close')
 }
 return <Link className={className} to={to} onClick={onClick} data-vt="self"><Icon name="back" size={16} />{children}</Link>
}
