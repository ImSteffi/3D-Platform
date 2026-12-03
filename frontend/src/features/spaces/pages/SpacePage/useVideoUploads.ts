import { useCallback, useEffect, useRef, useState } from 'react'
import { uploadFloorVideo, type TourDetail } from '../../../tours/api/tourRequests'

/** A video going up: one at a time, in the order picked. */
export type VideoUpload = { key: number; file: File; share: number; started: boolean }

export function fileSize(bytes: number): string {
 if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(bytes >= 10 * 1024 ** 3 ? 0 : 1)} GB`
 if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
 return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/**
 * Sends picked videos to a floor (or with areaId null to the whole space), one after another. The file goes up as it is (no compression in the browser or on
 * the server), so the stored video is the original, bit for bit.
 */
export function useVideoUploads(tourId: number, areaId: number | null, onUploaded: (tour: TourDetail) => void) {
 const [items, setItems] = useState<VideoUpload[]>([])
 const [error, setError] = useState('')
 const queue = useRef<VideoUpload[]>([])
 const nextKey = useRef(1)
 const running = useRef<{ key: number; controller: AbortController } | null>(null)
 const latest = useRef({ tourId, areaId, onUploaded })
 useEffect(() => { latest.current = { tourId, areaId, onUploaded } }, [tourId, areaId, onUploaded])

 const show = useCallback(() => setItems([...queue.current]), [])
 const update = useCallback((key: number, change: Partial<VideoUpload>) => {
  queue.current = queue.current.map(item => item.key === key ? { ...item, ...change } : item)
  show()
 }, [show])

 const pump = useCallback(async () => {
  if (running.current) return
  for (let next = queue.current[0]; next; next = queue.current[0]) {
   const key = next.key
   const controller = new AbortController()
   running.current = { key, controller }
   update(key, { started: true })
   const { tourId: tour, areaId: area } = latest.current
   try {
    latest.current.onUploaded(await uploadFloorVideo(tour, area, next.file, share => update(key, { share }), controller.signal))
   } catch (reason) {
    if (!controller.signal.aborted) setError(`${next.file.name}: ${reason instanceof Error ? reason.message : 'The video could not be uploaded.'}`)
   }
   running.current = null
   queue.current = queue.current.filter(item => item.key !== key)
   show()
  }
 }, [show, update])

 const add = useCallback((files: File[]) => {
  setError('')
  queue.current = [...queue.current, ...files.map(file => ({ key: nextKey.current++, file, share: 0, started: false }))]
  show()
  void pump()
 }, [pump, show])

 const cancel = useCallback((key: number) => {
  if (running.current?.key === key) running.current.controller.abort()
  queue.current = queue.current.filter(item => item.key !== key)
  show()
 }, [show])

 // Leaving the floor stops what is going up (and drops the half-sent file on the server).
 useEffect(() => () => {
  queue.current = []
  running.current?.controller.abort()
 }, [])

 // Closing the tab would cut a large upload short: the browser asks first.
 const active = items.length > 0
 useEffect(() => {
  if (!active) return
  const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
  window.addEventListener('beforeunload', warn)
  return () => window.removeEventListener('beforeunload', warn)
 }, [active])

 const clearError = useCallback(() => setError(''), [])
 return { items, add, cancel, error, clearError }
}
