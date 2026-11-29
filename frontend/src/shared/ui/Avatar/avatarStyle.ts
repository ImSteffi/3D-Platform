import type { CSSProperties } from 'react'
import type { AvatarFilter, AvatarFrame } from '../../../features/auth/api/auth'

/** The named looks, as CSS filters (like LinkedIn's: a light touch each). */
export const AVATAR_FILTERS: { value: AvatarFilter; label: string; css: string }[] = [
 { value: 'original', label: 'Original', css: '' },
 { value: 'studio', label: 'Studio', css: 'brightness(1.05) contrast(1.06) saturate(1.04)' },
 { value: 'spotlight', label: 'Spotlight', css: 'contrast(1.16) brightness(1.03)' },
 { value: 'prime', label: 'Prime', css: 'saturate(1.28) contrast(1.05)' },
 { value: 'classic', label: 'Classic', css: 'sepia(.22) contrast(1.06) saturate(.92)' },
 { value: 'edge', label: 'Edge', css: 'contrast(1.28) saturate(.86) brightness(.98)' },
 { value: 'luminate', label: 'Luminate', css: 'brightness(1.12) saturate(1.1) contrast(.96)' },
 { value: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.08)' },
]

/** The look and the adjustments together, as one CSS filter. */
export function avatarFilter(frame: AvatarFrame): string {
 const look = AVATAR_FILTERS.find(item => item.value === frame.filter)?.css ?? ''
 const adjust = [
  frame.brightness ? `brightness(${1 + frame.brightness / 200})` : '',
  frame.contrast ? `contrast(${1 + frame.contrast / 200})` : '',
  frame.saturation ? `saturate(${1 + frame.saturation / 100})` : '',
 ]
 return [look, ...adjust].filter(Boolean).join(' ') || 'none'
}

/**
 * Places the photo inside its round frame. Every length is a share of the frame, so the same frame shows the same at any size:
 * at zoom 1 the photo just covers the frame; x and y move its centre from the frame's centre.
 */
export function avatarImageStyle(frame: AvatarFrame): CSSProperties {
 const wide = frame.aspect >= 1
 const width = (wide ? frame.aspect : 1) * frame.zoom * 100
 const height = (wide ? 1 : 1 / frame.aspect) * frame.zoom * 100
 return {
  width: `${width}%`, height: `${height}%`,
  left: `${50 + frame.x * 100}%`, top: `${50 + frame.y * 100}%`,
  transform: `translate(-50%, -50%) rotate(${frame.rotate}deg) scale(${frame.flipX ? -1 : 1}, ${frame.flipY ? -1 : 1})`,
  filter: avatarFilter(frame),
 }
}

/** Up to two letters for someone without a photo. */
export function initialsOf(name: string): string {
 return name.split(' ').filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase() || '?'
}
