import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react'
import { createPortal } from 'react-dom'
import { removeAvatar, saveAvatarFrame, uploadAvatar, type Avatar as AvatarData, type AvatarFrame } from '../../../features/auth/api/auth'
import { imagePickerAccept, prepareImage } from '../../../features/tours/api/prepareImage'
import Avatar from '../../ui/Avatar/Avatar'
import { AVATAR_FILTERS, avatarImageStyle } from '../../ui/Avatar/avatarStyle'
import Button from '../../ui/Button/Button'
import Icon from '../../ui/Icon/Icon'
import './AvatarEditor.css'

const CENTRED: AvatarFrame = { x: 0, y: 0, zoom: 1, rotate: 0, flipX: false, flipY: false, aspect: 1, filter: 'original', brightness: 0, contrast: 0, saturation: 0 }
/** A profile photo never needs more than this on its long side. */
const MAX_SIDE = 1600
const MAX_ZOOM = 4

/** The photo, made smaller in the browser, as a JPEG; with its width over its height. */
async function shrink(file: File): Promise<{ blob: Blob; aspect: number }> {
 const ready = await prepareImage(file, 'photo')
 const bitmap = await createImageBitmap(ready, { imageOrientation: 'from-image' })
 try {
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .9))
  if (!blob) throw new Error('This photo could not be prepared. Try another one.')
  return { blob, aspect: bitmap.width / bitmap.height }
 } finally { bitmap.close() }
}

type Tab = 'crop' | 'filter' | 'adjust'

type Props = {
 name: string
 avatar: AvatarData | null
 onSaved: (avatar: AvatarData | null) => void
 onClose: () => void
}

/**
 * The person's own profile photo, as on LinkedIn: drag it to place the face in the circle, zoom, straighten, turn and flip it,
 * pick a look, adjust light and colour, and save. The original stays whole, so it can be moved again later.
 */
export default function AvatarEditor({ name, avatar, onSaved, onClose }: Props) {
 const dialog = useRef<HTMLDialogElement>(null)
 const ring = useRef<HTMLDivElement>(null)
 const fileInput = useRef<HTMLInputElement>(null)
 const [frame, setFrame] = useState<AvatarFrame>(avatar?.frame ?? CENTRED)
 // A new photo picked here, not saved yet.
 const [picked, setPicked] = useState<{ blob: Blob; url: string } | null>(null)
 const [tab, setTab] = useState<Tab>('crop')
 const [busy, setBusy] = useState<'save' | 'remove' | 'pick' | null>(null)
 const [error, setError] = useState('')
 const src = picked?.url ?? avatar?.url ?? null
 // Rotation is quarter turns (buttons) plus a fine angle (straighten slider).
 const quarter = Math.round(frame.rotate / 90)
 const fine = frame.rotate - quarter * 90

 useEffect(() => {
  const element = dialog.current!
  const overflow = document.body.style.overflow
  element.showModal()
  document.body.style.overflow = 'hidden'
  return () => { element.close(); document.body.style.overflow = overflow }
 }, [])
 useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url) }, [picked])

 const change = (patch: Partial<AvatarFrame>) => setFrame(current => ({ ...current, ...patch }))

 async function pick(file: File | undefined) {
  if (!file) return
  setBusy('pick'); setError('')
  try {
   const { blob, aspect } = await shrink(file)
   setPicked({ blob, url: URL.createObjectURL(blob) })
   setFrame({ ...CENTRED, aspect })
   setTab('crop')
  } catch (reason) { setError(reason instanceof Error ? reason.message : 'This photo could not be opened. Try another one.') }
  finally { setBusy(null) }
 }

 async function save() {
  setBusy('save'); setError('')
  try {
   if (picked) await uploadAvatar(picked.blob, frame.aspect)
   onSaved(await saveAvatarFrame(frame))
   onClose()
  } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your photo could not be saved. Please try again.') }
  finally { setBusy(null) }
 }

 async function remove() {
  setBusy('remove'); setError('')
  try { await removeAvatar(); onSaved(null); onClose() }
  catch (reason) { setError(reason instanceof Error ? reason.message : 'Your photo could not be removed. Please try again.') }
  finally { setBusy(null) }
 }

 // Dragging moves the photo under the circle, in circle widths, so it lands where the finger or mouse put it.
 const drag = useRef<{ id: number; x: number; y: number; from: AvatarFrame } | null>(null)
 function onPointerDown(event: PointerEvent<HTMLDivElement>) {
  if (!src || event.button !== 0) return
  event.currentTarget.setPointerCapture(event.pointerId)
  drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: frame }
 }
 function onPointerMove(event: PointerEvent<HTMLDivElement>) {
  const start = drag.current
  const size = ring.current?.offsetWidth
  if (!start || start.id !== event.pointerId || !size) return
  change({ x: start.from.x + (event.clientX - start.x) / size, y: start.from.y + (event.clientY - start.y) / size })
 }
 const onPointerUp = () => { drag.current = null }
 function onWheel(event: WheelEvent<HTMLDivElement>) {
  if (!src) return
  change({ zoom: Math.min(MAX_ZOOM, Math.max(1, frame.zoom * (event.deltaY < 0 ? 1.06 : 1 / 1.06))) })
 }
 // Keyboard: arrows move, + and - zoom.
 function onStageKey(event: KeyboardEvent<HTMLDivElement>) {
  const step = event.shiftKey ? .05 : .01
  const moves: Record<string, Partial<AvatarFrame>> = {
   ArrowLeft: { x: frame.x - step }, ArrowRight: { x: frame.x + step }, ArrowUp: { y: frame.y - step }, ArrowDown: { y: frame.y + step },
   '+': { zoom: Math.min(MAX_ZOOM, frame.zoom + .05) }, '=': { zoom: Math.min(MAX_ZOOM, frame.zoom + .05) }, '-': { zoom: Math.max(1, frame.zoom - .05) },
  }
  if (!moves[event.key]) return
  event.preventDefault()
  change(moves[event.key])
 }

 const slider = (label: string, value: number, min: number, max: number, step: number, set: (value: number) => void, shown: string) =>
  <label className="ave-slider">
   <span className="ave-slider-head"><span>{label}</span><span className="num">{shown}</span></span>
   <input type="range" min={min} max={max} step={step} value={value} disabled={!src} onChange={event => set(Number(event.target.value))} />
  </label>
 const tool = (label: string, icon: ReactNode, onClick: () => void, pressed?: boolean) =>
  <button type="button" className="ave-tool" title={label} aria-label={label} aria-pressed={pressed} disabled={!src} onClick={onClick}>{icon}</button>

 return createPortal(<dialog ref={dialog} className="ave" aria-labelledby="ave-title" onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
  <header className="ave-head">
   <h2 id="ave-title">Edit photo</h2>
   <button type="button" className="ave-close" aria-label="Close" disabled={!!busy} onClick={onClose}><Icon name="close" size={20} /></button>
  </header>

  <div className="ave-body">
   <div className={`ave-stage${src ? '' : ' ave-stage--empty'}`} tabIndex={src ? 0 : -1} aria-label="Photo: drag to move it in the circle, scroll to zoom"
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={onWheel} onKeyDown={onStageKey}>
    {src ? <div ref={ring} className="ave-ring">
     <img src={src} alt="" draggable={false} style={avatarImageStyle(frame)} />
     <span className="ave-mask" aria-hidden="true" />
    </div> : <div className="ave-empty">
     <Avatar name={name} avatar={null} size={120} />
     <p>Add a photo of yourself. You can place your face in the circle after.</p>
     <Button icon="upload" loading={busy === 'pick'} onClick={() => fileInput.current?.click()}>Add photo</Button>
    </div>}
   </div>

   <div className="ave-panel">
    <div className="ave-tabs" role="tablist" aria-label="Edit">
     {(['crop', 'filter', 'adjust'] as Tab[]).map(item => <button key={item} type="button" role="tab" aria-selected={tab === item} className="ave-tab" onClick={() => setTab(item)}>
      {item === 'crop' ? 'Crop' : item === 'filter' ? 'Filter' : 'Adjust'}
     </button>)}
    </div>

    {tab === 'crop' && <div className="ave-pane" role="tabpanel">
     <div className="ave-tools">
      {tool('Turn left', <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9a8 8 0 1 1 1 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2.5 3" /><path d="M4 4v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>,
       () => change({ rotate: (quarter - 1) * 90 + fine }))}
      {tool('Turn right', <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M20 9a8 8 0 1 0-1 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2.5 3" /><path d="M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>,
       () => change({ rotate: (quarter + 1) * 90 + fine }))}
      {tool('Flip sideways', <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3v18M9 6 3 18h6V6ZM15 6l6 12h-6V6Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>,
       () => change({ flipX: !frame.flipX }), frame.flipX)}
      {tool('Flip upside down', <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 12h18M6 9 18 3v6H6ZM6 15l12 6v-6H6Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>,
       () => change({ flipY: !frame.flipY }), frame.flipY)}
     </div>
     {slider('Zoom', frame.zoom, 1, MAX_ZOOM, .01, zoom => change({ zoom }), `${Math.round(frame.zoom * 100)}%`)}
     {slider('Straighten', fine, -45, 45, .5, value => change({ rotate: quarter * 90 + value }), `${fine.toFixed(1)}°`)}
     <p className="ave-hint">Drag the photo to place your face in the circle.</p>
    </div>}

    {tab === 'filter' && <div className="ave-pane ave-filters" role="tabpanel">
     {AVATAR_FILTERS.map(look => <button key={look.value} type="button" className="ave-look" aria-pressed={frame.filter === look.value} disabled={!src}
      onClick={() => change({ filter: look.value })}>
      <Avatar name={name} avatar={null} size={64} preview={src ? { src, frame: { ...frame, filter: look.value } } : undefined} />
      <span>{look.label}</span>
     </button>)}
    </div>}

    {tab === 'adjust' && <div className="ave-pane" role="tabpanel">
     {slider('Brightness', frame.brightness, -100, 100, 1, brightness => change({ brightness }), String(frame.brightness))}
     {slider('Contrast', frame.contrast, -100, 100, 1, contrast => change({ contrast }), String(frame.contrast))}
     {slider('Saturation', frame.saturation, -100, 100, 1, saturation => change({ saturation }), String(frame.saturation))}
     <Button variant="quiet" disabled={!src || (!frame.brightness && !frame.contrast && !frame.saturation)} onClick={() => change({ brightness: 0, contrast: 0, saturation: 0 })}>Reset</Button>
    </div>}

    <div className="ave-result" aria-hidden="true">
     <Avatar name={name} avatar={null} size={56} preview={src ? { src, frame } : undefined} />
     <Avatar name={name} avatar={null} size={32} preview={src ? { src, frame } : undefined} />
    </div>
   </div>
  </div>

  {error && <p className="ave-error" role="alert">{error}</p>}
  <footer className="ave-foot">
   <div className="ave-foot-side">
    <input ref={fileInput} type="file" accept={imagePickerAccept} hidden onChange={event => { void pick(event.target.files?.[0]); event.target.value = '' }} />
    {src && <Button variant="secondary" icon="upload" disabled={!!busy} loading={busy === 'pick'} onClick={() => fileInput.current?.click()}>Change photo</Button>}
    {avatar && !picked && <Button variant="quiet" icon="trash" disabled={!!busy} loading={busy === 'remove'} onClick={() => { void remove() }}>Delete photo</Button>}
   </div>
   <Button disabled={!src || !!busy} loading={busy === 'save'} onClick={() => { void save() }}>Save changes</Button>
  </footer>
 </dialog>, document.body)
}
