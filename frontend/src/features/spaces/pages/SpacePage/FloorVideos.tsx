import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Button, Icon, InlineError, Spinner } from '../../../../shared/ui'
import { floorVideoDownloadUrl, floorVideoUrl, onGalleryLink, type FloorVideo, type TourArea, type TourDetail } from '../../../tours/api/tourRequests'
import { fileSize, type VideoUpload } from './useVideoUploads'

type Props = {
 tour: TourDetail
 area: TourArea
 editable: boolean
 busy: boolean
 uploads: VideoUpload[]
 error: string
 onCancel: (key: number) => void
 onClearError: () => void
 onDelete: (videoId: number) => void
}

/** A floor's videos, under its photos: each opens in a player; the original file can be saved. */
export default function FloorVideos({ tour, area, editable, busy, uploads, error, onCancel, onClearError, onDelete }: Props) {
 const videos = area.videos ?? []
 const [playing, setPlaying] = useState<FloorVideo | null>(null)
 const canDownload = !onGalleryLink()
 const canDelete = (video: FloorVideo) => editable && (!onGalleryLink() || video.viaLink)
 if (playing && !videos.some(video => video.id === playing.id)) setPlaying(null)
 if (!videos.length && !uploads.length && !error) return null
 return <div className="floor-videos">
  <h4 className="floor-videos-title">Videos{videos.length > 0 && <span className="desk-count">{videos.length}</span>}</h4>
  <ul className="floor-video-list">
   {videos.map(video => <li key={video.id} className="floor-video">
    <button type="button" className="floor-video-open" onClick={() => setPlaying(video)} title="Play">
     <span className="floor-video-icon"><Icon name="play" size={14} /></span>
     <span className="floor-video-name">{video.name}</span>
     <span className="floor-video-size">{fileSize(video.size)}</span>
    </button>
    {canDownload && <a className="floor-video-action" href={floorVideoDownloadUrl(tour.id, video.id)} download
     aria-label={`Download ${video.name}`} title="Download the original file"><Icon name="download" size={15} /></a>}
    {canDelete(video) && <button type="button" className="floor-video-action floor-video-delete" disabled={busy}
     aria-label={`Delete ${video.name}`} title="Delete this video" onClick={() => onDelete(video.id)}><Icon name="trash" size={15} /></button>}
   </li>)}
   {uploads.map(upload => <li key={upload.key} className="floor-video is-uploading">
    <div className="floor-video-open">
     <span className="floor-video-icon">{upload.started ? <Spinner size={14} /> : <Icon name="clock" size={14} />}</span>
     <span className="floor-video-name">{upload.file.name}</span>
     <span className="floor-video-size">{upload.started ? `${Math.floor(upload.share * 100)}% of ${fileSize(upload.file.size)}` : 'Waiting'}</span>
     <span className="floor-video-progress" style={{ transform: `scaleX(${upload.share})` }} aria-hidden="true" />
    </div>
    <button type="button" className="floor-video-action" aria-label={`Stop uploading ${upload.file.name}`} title="Stop"
     onClick={() => onCancel(upload.key)}><Icon name="close" size={15} /></button>
   </li>)}
  </ul>
  {error && <InlineError onRetry={onClearError} retryLabel="OK">{error}</InlineError>}
  {playing && <VideoPlayer url={floorVideoUrl(tour.id, playing.id)} name={playing.name}
   downloadUrl={canDownload ? floorVideoDownloadUrl(tour.id, playing.id) : undefined} onClose={() => setPlaying(null)} />}
 </div>
}

/** The video, large, over a dark backdrop. Esc closes. Some lossless formats do not play in a browser: then it says so. */
function VideoPlayer({ url, name, downloadUrl, onClose }: { url: string; name: string; downloadUrl?: string; onClose: () => void }) {
 const root = useRef<HTMLDivElement>(null)
 const [unplayable, setUnplayable] = useState(false)
 useEffect(() => {
  root.current?.focus()
  const body = document.body.style
  const before = body.overflow
  body.overflow = 'hidden'
  return () => { body.overflow = before }
 }, [])
 function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === 'Escape') { event.preventDefault(); onClose() }
 }
 return createPortal(<div ref={root} className="photo-viewer on-dark" role="dialog" aria-modal="true" aria-label={name} tabIndex={-1}
  onKeyDown={onKeyDown} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
  <div className="photo-viewer-bar">
   <span className="photo-viewer-count">{name}</span>
   <div className="photo-viewer-actions">
    {downloadUrl && <Button variant="secondary" icon="download" href={downloadUrl} download>Download original</Button>}
    <Button variant="secondary" icon="close" aria-label="Close" title="Close (Esc)" onClick={onClose} />
   </div>
  </div>
  <div className="photo-viewer-stage" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
   {unplayable
    ? <p className="floor-video-unplayable">This video’s format does not play in the browser.{downloadUrl ? ' Download the original to watch it.' : ''}</p>
    : <video className="floor-video-player" src={url} controls autoPlay playsInline preload="metadata" onError={() => setUnplayable(true)} />}
  </div>
 </div>, document.body)
}
