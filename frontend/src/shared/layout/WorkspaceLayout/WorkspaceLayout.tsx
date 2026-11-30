import { PLATFORM_NAME } from '../../brand'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { pageTransition } from '../../ui/pageTransition'
import { changePage, notePage } from './pageCards'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { getCurrentUser, logout, type CurrentUser } from '../../../features/auth/api/auth'
import { getAdminTourRequests, getTourRequests, type TourSummary } from '../../../features/tours/api/tourRequests'
import { WorkspaceContext } from './WorkspaceContext'
import Backdrop from '../Backdrop/Backdrop'
import BackdropProvider from '../Backdrop/BackdropProvider'
import { useBackdropState, type ShellMode } from '../Backdrop/backdropContext'
import Icon, { type IconName } from '../../ui/Icon/Icon'
import Avatar from '../../ui/Avatar/Avatar'
import AvatarEditor from './AvatarEditor'
import ScanViewer from '../../../features/scans/components/ScanViewer/ScanViewer'
import './WorkspaceLayout.css'

const waitingOnOperator = (tour: TourSummary) => tour.status === 'SUBMITTED' || tour.status === 'PHOTOS_SUBMITTED' || tour.status === 'APPROVED'
 || (tour.status === 'PLAN_READY' && (tour.areasToPlan ?? 0) > 0)
// The tabs of one Space share a key so switching tab does not remount the page.
const routeKeyOf = (pathname: string) => pathname.replace(/^(\/spaces\/[^/]+)\/.*$/, '$1')

export default function WorkspaceLayout() {
 return <BackdropProvider><Shell /></BackdropProvider>
}

function Shell() {
 const [user, setUser] = useState<CurrentUser | null>(null)
 const [error, setError] = useState('')
 const [logoutError, setLogoutError] = useState('')
 const [loggingOut, setLoggingOut] = useState(false)
 const [accountOpen, setAccountOpen] = useState(false)
 const [editingPhoto, setEditingPhoto] = useState(false)
 const [tours, setTours] = useState<TourSummary[] | null>(null)
 const accountToggle = useRef<HTMLButtonElement>(null)
 const accountSignOut = useRef<HTMLButtonElement>(null)
 const navigate = useNavigate()
 const { pathname, key: locationKey } = useLocation()
 // Remembers where each page was opened from, so Back can move its card into that page's card (BackLink).
 useEffect(() => { notePage(locationKey, pathname) }, [locationKey, pathname])
 const backdrop = useBackdropState()
 const routeKey = routeKeyOf(pathname)
 const operator = !!user?.platformAdmin
 const signedIn = !!user

 useEffect(() => {
  let active = true
  getCurrentUser().then(current => {
   if (!active) return
   if (!current) navigate('/login', { replace: true })
   else setUser(current)
  }).catch(() => { if (active) setError('We could not reach the server. Check your connection and refresh the page.') })
  return () => { active = false }
 }, [navigate])

 // Sidebar data: the customer's spaces, or the operator's queue count. Refreshed on every navigation; a failure keeps the last list.
 useEffect(() => {
  if (!signedIn) return
  let active = true
  const request = operator ? getAdminTourRequests() : getTourRequests()
  request.then(loaded => { if (active) setTours(loaded) })
   .catch(() => {})
  return () => { active = false }
 }, [signedIn, operator, routeKey])

 useEffect(() => {
  if (!accountOpen) return
  accountSignOut.current?.focus()
  const close = (event: KeyboardEvent) => {
   if (event.key === 'Escape') { setAccountOpen(false); accountToggle.current?.focus() }
  }
  window.addEventListener('keydown', close)
  return () => window.removeEventListener('keydown', close)
 }, [accountOpen])

 async function signOut() {
  if (loggingOut) return
  setLoggingOut(true); setLogoutError('')
  try { await logout(); pageTransition(() => navigate('/login', { replace: true }), { kind: 'logout', waitFor: '.login-panel' }) }
  catch { setLogoutError('Could not sign out. Check your connection and try again.') }
  finally { setLoggingOut(false) }
 }

 if (error) return <div className="workspace-gate"><Backdrop /><p className="workspace-gate-panel" role="alert">{error}</p></div>
 if (!user) return <div className="workspace-gate"><Backdrop /><p className="workspace-gate-panel workspace-gate-panel--loading" role="status"><Icon name="cube" size={22} />Opening your account…</p></div>

 const mode: ShellMode = backdrop.mode ?? (operator ? 'desk' : 'place')
 const home = operator ? '/review' : '/spaces'
 const roleLine = operator ? 'Team' : 'Customer'
 const queueCount = operator && tours ? tours.filter(waitingOnOperator).length : 0
 const items: { to: string; icon: IconName; label: string; badge?: number }[] = operator
  ? [{ to: '/review', icon: 'queue', label: 'Queue', badge: queueCount }, { to: '/users', icon: 'users', label: 'Users' }, { to: '/analytics', icon: 'chart', label: 'Analytics' }]
  : [{ to: '/spaces', icon: 'spaces', label: 'Spaces' }, { to: '/learn', icon: 'learn', label: 'Learn' }]
 const signOutLabel = loggingOut ? 'Signing out…' : 'Sign out'

 /**
  * Every link inside the app changes the page as one soft motion; the sidebar stays put. A link with data-vt-morph-to
  * (a space's card) grows into that element on the new page. Links that handle their own click (data-vt="self") are left alone.
  */
 function onLinkClick(event: MouseEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
  if (!link || link.target || link.hasAttribute('download') || link.dataset.vt === 'self') return
  const url = new URL(link.href, window.location.href)
  if (url.origin !== window.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/tour-viewer/')) return
  const to = url.pathname + url.search + url.hash
  if (to === window.location.pathname + window.location.search + window.location.hash) return
  event.preventDefault()
  const morphTo = link.dataset.vtMorphTo
  // The space remembers it was opened from a card, so Back can shrink it into that card again (BackLink).
  if (morphTo) { pageTransition(() => navigate(to, { state: { fromCard: true } }), { kind: 'open', morph: { from: link, to: morphTo, shell: true } }); return }
  // Between pages that each have a card: the card stays and changes its contents.
  changePage(() => navigate(to), url.pathname)
 }

 return <WorkspaceContext.Provider value={user}>
  <div className={`workspace workspace--${mode}`} onClickCapture={onLinkClick}>
   <Backdrop mode={mode} url={backdrop.url} />
   <a className="skip-link" href="#workspace-main">Skip to content</a>
   {mode !== 'lens' && <header className="workspace-topbar">
    <Link className="workspace-brand" to={home}><span className="brand-symbol"><Icon name="cube" size={18} /></span><span>{PLATFORM_NAME}</span></Link>
    <button ref={accountToggle} type="button" className="workspace-avatar workspace-avatar--button" aria-label={`Account: ${user.displayName}`}
     aria-haspopup="true" aria-expanded={accountOpen} aria-controls="workspace-account-menu" onClick={() => setAccountOpen(!accountOpen)}><Avatar name={user.displayName} avatar={user.avatar} size={40} /></button>
    {accountOpen && <>
     <button type="button" className="account-scrim" aria-label="Close account menu" tabIndex={-1} onClick={() => setAccountOpen(false)} />
     <div id="workspace-account-menu" className="account-menu" role="group" aria-label="Account">
      <p className="account-text"><strong>{user.displayName}</strong><small>{roleLine}</small></p>
      <button type="button" className="account-signout" onClick={() => { setAccountOpen(false); setEditingPhoto(true) }}><Icon name="image" size={17} />{user.avatar ? 'Edit photo' : 'Add photo'}</button>
      <button ref={accountSignOut} type="button" className="account-signout" onClick={() => { void signOut() }} disabled={loggingOut}><Icon name="logout" size={17} />{signOutLabel}</button>
      {logoutError && <p className="account-error" role="alert">{logoutError}</p>}
     </div>
    </>}
   </header>}
   {mode !== 'lens' && <aside className="sidebar" aria-label="Main navigation">
    <Link className="workspace-brand" to={home}><span className="brand-symbol"><Icon name="cube" size={18} /></span><span>{PLATFORM_NAME}</span></Link>
    <nav className="sidebar-nav">
     {items.map(item => <NavLink key={item.to} to={item.to}>
      <Icon name={item.icon} /><span>{item.label}</span>
      {!!item.badge && <b className="sidebar-badge" aria-label={`${item.badge} waiting for you`}>{item.badge}</b>}
     </NavLink>)}
    </nav>
    <div className="sidebar-account">
     <div className="account-id">
      {/* The picture is the way in: click it to add or move your photo. */}
      <button type="button" className="account-photo" title={user.avatar ? 'Edit your photo' : 'Add your photo'} aria-label={user.avatar ? 'Edit your photo' : 'Add your photo'}
       onClick={() => setEditingPhoto(true)}>
       <Avatar name={user.displayName} avatar={user.avatar} size={36} />
       <span className="account-photo-badge" aria-hidden="true"><Icon name="edit" size={10} /></span>
      </button>
      <p className="account-text"><strong>{user.displayName}</strong><small>{roleLine}</small></p>
     </div>
     <button type="button" className="account-signout" onClick={() => { void signOut() }} disabled={loggingOut}><Icon name="logout" size={17} />{signOutLabel}</button>
     {logoutError && <p className="account-error" role="alert">{logoutError}</p>}
    </div>
   </aside>}
   <div className="workspace-body">
    <div id="workspace-main" className="route-content" key={routeKey} tabIndex={-1}><ScanViewer><Outlet /></ScanViewer></div>
   </div>
   {editingPhoto && <AvatarEditor name={user.displayName} avatar={user.avatar}
    onSaved={avatar => setUser(current => current && { ...current, avatar })} onClose={() => setEditingPhoto(false)} />}
  </div>
 </WorkspaceContext.Provider>
}
