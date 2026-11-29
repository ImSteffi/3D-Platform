import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../../shared/ui'

type Props = {
 /** Full-size image URL of each photo, in gallery order. */
 urls: string[]
 index: number
 title: string
 /** Shown only when this photo may be deleted. */
 canDelete: boolean
 busy: boolean
 onIndex: (index: number) => void
 onDelete: () => void
 /** Saves the photo shown as a file. */
 downloadUrl?: string
 /** The thumbnail of a photo in the gallery, if it is on screen: the photo grows out of it and shrinks back into it. */
 origin?: (index: number) => HTMLElement | null
 onClose: () => void
}

/** A signed link can fail once right after an upload: try again a moment later. */
function retry(event: SyntheticEvent<HTMLImageElement>) {
 const img = event.currentTarget
 if (img.dataset.retried) return
 img.dataset.retried = '1'
 const src = img.src
 window.setTimeout(() => { img.src = src + (src.includes('?') ? '&' : '?') + 'retry=1' }, 1500)
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The transform that puts `to` exactly over `from` (both screen boxes). */
function between(from: DOMRect, to: DOMRect): string {
 return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`
}

/** One floor photo at a time, large, over a dark backdrop. Arrow keys step, Esc closes. It grows out of the thumbnail it was opened from. */
export default function FloorPhotoViewer({ urls, index, title, canDelete, downloadUrl, busy, onIndex, onDelete, origin, onClose }: Props) {
 const root = useRef<HTMLDivElement>(null)
 const image = useRef<HTMLImageElement>(null)
 const grown = useRef(false)
 const [closing, setClosing] = useState(false)
 const count = urls.length
 const step = (by: number) => { if (count > 1) onIndex((index + by + count) % count) }

 useEffect(() => {
  root.current?.focus()
  const body = document.body.style
  const before = body.overflow
  body.overflow = 'hidden'
  return () => { body.overflow = before }
 }, [])

 // Load the neighbours ahead so stepping feels instant.
 useEffect(() => {
  if (count < 2) return
  for (const near of [index + 1, index - 1]) new Image().src = urls[(near + count) % count]
 }, [urls, index, count])

 /** The first photo grows out of its thumbnail, so the eye never loses it. */
 function grow() {
  const img = image.current
  if (grown.current || !img) return
  grown.current = true
  const thumb = origin?.(index)
  if (!thumb || calm()) return
  img.animate([{ transform: between(thumb.getBoundingClientRect(), img.getBoundingClientRect()), borderRadius: '12px' }, { transform: 'none' }],
   { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' })
 }

 /** Closing shrinks the photo back into its thumbnail (when it is on screen), then closes. */
 function close() {
  if (closing) return
  const img = image.current
  const thumb = origin?.(index)
  const box = thumb?.getBoundingClientRect()
  if (!img || !box || calm() || box.bottom < 0 || box.top > window.innerHeight) { onClose(); return }
  setClosing(true)
  img.animate([{ transform: 'none' }, { transform: between(box, img.getBoundingClientRect()) }],
   { duration: 240, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }).finished.then(onClose, onClose)
 }

 function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === 'Escape') { event.preventDefault(); close() }
  else if (event.key === 'ArrowRight') { event.preventDefault(); step(1) }
  else if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1) }
  else if (event.key === 'Tab') {
   // Keep focus inside the dialog.
   const items = Array.from(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])
   if (!items.length) return
   const first = items[0], last = items[items.length - 1]
   if (event.shiftKey && (document.activeElement === first || document.activeElement === root.current)) { event.preventDefault(); last.focus() }
   else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
 }

 return createPortal(<div ref={root} className={`photo-viewer on-dark${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-label={`${title}: photo ${index + 1} of ${count}`} tabIndex={-1}
  onKeyDown={onKeyDown} onClick={event => { if (event.target === event.currentTarget) close() }}>
  <div className="photo-viewer-bar">
   <span className="photo-viewer-count" aria-live="polite">{index + 1} / {count}</span>
   <div className="photo-viewer-actions">
    {downloadUrl && <Button variant="secondary" icon="download" href={downloadUrl} download>Download</Button>}
    {canDelete && <Button variant="secondary" icon="trash" disabled={busy} onClick={onDelete}>Delete</Button>}
    <Button variant="secondary" icon="close" aria-label="Close" title="Close (Esc)" onClick={close} />
   </div>
  </div>
  <div className="photo-viewer-stage" onClick={event => { if (event.target === event.currentTarget) close() }}>
   <img ref={image} key={urls[index]} src={urls[index]} alt={`Photo ${index + 1} of ${count}`} draggable={false} onError={retry}
    onLoad={grow} />
  </div>
  {count > 1 && <>
   <Button variant="secondary" icon="chevron" className="photo-viewer-step photo-viewer-prev" aria-label="Previous photo" title="Previous (Left arrow)" onClick={() => step(-1)} />
   <Button variant="secondary" icon="chevron" className="photo-viewer-step photo-viewer-next" aria-label="Next photo" title="Next (Right arrow)" onClick={() => step(1)} />
  </>}
 </div>, document.body)
}
