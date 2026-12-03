import { useEffect, useState } from 'react'
import { Button, InlineError, Segmented } from '../../../../shared/ui'
import { createGalleryLink, getGalleryLink, revokeGalleryLink, setGalleryLinkLifetime, setGalleryLinkVideos, type GalleryLink } from '../../../tours/api/tourRequests'

const fullUrl = (link: GalleryLink) => link.url ?? `${window.location.origin}${link.path}`
const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000))

/** How long the link works. 'forever': until it is turned off. */
type Lifetime = '7' | '30' | 'forever'
const lifetimes: { value: Lifetime; label: string }[] = [
 { value: '7', label: '7 days' },
 { value: '30', label: '30 days' },
 { value: 'forever', label: 'No end' },
]
const days = (lifetime: Lifetime) => lifetime === 'forever' ? null : Number(lifetime)

/**
 * The link sent to a customer: opening it signs them in to their account and opens this space. It works for 7 or
 * 30 days, or with no end until it is turned off. Changing that keeps the same link, so the customer's copy keeps working.
 */
export default function GalleryLinkControl({ spaceId }: { spaceId: number }) {
 const [link, setLink] = useState<GalleryLink | null | undefined>(undefined)
 // For a new link: how long it will work. A working link shows its own.
 const [choice, setChoice] = useState<Lifetime>('7')
 // For a new link: whether it may upload videos. A working link shows its own.
 const [videosChoice, setVideosChoice] = useState(false)
 const [busy, setBusy] = useState(false)
 const [copied, setCopied] = useState(false)
 const [error, setError] = useState('')

 useEffect(() => {
  let active = true
  getGalleryLink(spaceId).then(found => { if (active) setLink(found) })
   .catch(() => { if (active) setLink(null) })
  return () => { active = false }
 }, [spaceId])

 async function run(action: () => Promise<void>) {
  setBusy(true); setError('')
  try { await action() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Something went wrong. Try again.') }
  finally { setBusy(false) }
 }

 async function copy(target: GalleryLink) {
  try { await navigator.clipboard.writeText(fullUrl(target)); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }
  catch { setError('Could not copy. Select the link and copy it by hand.') }
 }

 if (link === undefined) return null

 // A working link: "No end" is pressed when it has none; a dated link shows its days left instead.
 const current: Lifetime | '' = link ? (link.expiresAt === null ? 'forever' : '') : choice
 const left = link?.expiresAt ? daysLeft(link.expiresAt) : null
 const videosOn = link ? link.videos : videosChoice

 return <div className="gallery-link">
  {link && <input className="gallery-link-url" readOnly value={fullUrl(link)} onFocus={event => event.currentTarget.select()} aria-label="Gallery link" />}
  <div className="gallery-link-lifetime">
   <span className="gallery-link-expiry">{link ? 'Works for' : 'Link works for'}</span>
   <Segmented<Lifetime | ''> aria-label="How long the link works" value={current}
    options={lifetimes.map(option => ({ ...option, disabled: busy }))}
    onChange={value => {
     if (!value) return
     if (!link) { setChoice(value); return }
     void run(async () => { setLink(await setGalleryLinkLifetime(spaceId, days(value))) })
    }} />
   {link && <span className="gallery-link-expiry">{left === null ? 'until you turn it off' : `${left} ${left === 1 ? 'day' : 'days'} left`}</span>}
  </div>
  <div className="gallery-link-videos">
   <button type="button" role="switch" className="gallery-switch" aria-checked={videosOn} aria-labelledby="gallery-link-videos-label" disabled={busy}
    onClick={() => {
     if (!link) { setVideosChoice(!videosChoice); return }
     void run(async () => { setLink(await setGalleryLinkVideos(spaceId, !link.videos)) })
    }}><span className="gallery-switch-thumb" aria-hidden="true" /></button>
   <span id="gallery-link-videos-label" className="gallery-link-videos-label">Video upload</span>
   <span className="gallery-link-expiry">{videosOn ? 'The link shows Import video.' : 'Photos only.'}</span>
  </div>
  {link ? <>
   <Button variant="secondary" icon={copied ? 'check' : 'copy'} onClick={() => copy(link)}>{copied ? 'Copied' : 'Copy'}</Button>
   <Button variant="quiet" loading={busy} onClick={() => run(async () => { setLink(await createGalleryLink(spaceId, link.expiresAt === null ? null : 7)) })}
    title="Make a new link. The old link stops working.">Renew</Button>
   <Button variant="quiet" disabled={busy} onClick={() => run(async () => { await revokeGalleryLink(spaceId); setLink(null) })}>Turn off</Button>
  </> : <Button variant="secondary" icon="link" loading={busy}
   onClick={() => run(async () => { const made = await createGalleryLink(spaceId, days(choice), videosChoice); setLink(made); await copy(made) })}>
   Create gallery link
  </Button>}
  {error && <InlineError>{error}</InlineError>}
 </div>
}
