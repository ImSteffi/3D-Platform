import type { MouseEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import Icon from '../Icon/Icon'
import { pageTransition } from '../pageTransition'

type Props = {
 to: string
 children?: ReactNode
 className?: string
 /** The page shrinks back into what it opened from: `from` on this page, `to` on the page going back to (a space's card). */
 morph?: { from: string; to: string }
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
  pageTransition(go, morph ? { kind: 'close', morph: { from: document.querySelector(morph.from), to: morph.to, shell: true } } : { kind: 'close' })
 }
 return <Link className={className} to={to} onClick={onClick} data-vt="self"><Icon name="back" size={16} />{children}</Link>
}
