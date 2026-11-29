import type { Avatar as AvatarData, AvatarFrame } from '../../../features/auth/api/auth'
import { avatarImageStyle, initialsOf } from './avatarStyle'
import './Avatar.css'

type Props = {
 name: string
 avatar: AvatarData | null | undefined
 /** Width and height in pixels. */
 size?: number
 className?: string
 /** A photo shown instead of the saved one, as it is being edited. */
 preview?: { src: string; frame: AvatarFrame }
}

/** A person's round picture: their framed photo, or their initials. Decorative: the name is always shown next to it. */
export default function Avatar({ name, avatar, size = 36, className = '', preview }: Props) {
 const shown = preview ?? (avatar ? { src: avatar.url, frame: avatar.frame } : null)
 return <span className={`avatar ${shown ? 'avatar--photo' : ''} ${className}`.trim()} style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size / 3)) }} aria-hidden="true">
  {shown ? <img src={shown.src} alt="" draggable={false} decoding="async" style={avatarImageStyle(shown.frame)} /> : initialsOf(name)}
 </span>
}
