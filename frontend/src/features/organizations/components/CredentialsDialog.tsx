import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, Icon } from '../../../shared/ui'
import '../../../shared/ui/ConfirmDialog/ConfirmDialog.css'
import type { CreatedUser } from '../api/organizationUsers'

/**
 * The sign-in a person was just given, in a popup that shows once. The copy button on the card copies
 * the email and password one time: it turns into a green tick, and the password is hidden after that.
 */
export default function CredentialsDialog({ created, onClose }: { created: CreatedUser; onClose: () => void }) {
 const dialog = useRef<HTMLDialogElement>(null)
 const copyButton = useRef<HTMLButtonElement>(null)
 const id = useId()
 const [copied, setCopied] = useState(false)
 const [error, setError] = useState('')
 useEffect(() => {
  const element = dialog.current!
  const previousOverflow = document.body.style.overflow
  element.showModal()
  copyButton.current?.focus()
  document.body.style.overflow = 'hidden'
  return () => { element.close(); document.body.style.overflow = previousOverflow }
 }, [])

 async function copy() {
  if (copied) return
  try {
   await navigator.clipboard.writeText(`${created.user.email}\n${created.password}`)
   setCopied(true)
   setError('')
  } catch {
   setError('Could not copy to the clipboard. Try again.')
  }
 }

 return createPortal(<dialog ref={dialog} className="confirm-dialog" aria-labelledby={id + '-title'}
  onCancel={event => { event.preventDefault(); onClose() }}>
  <h2 id={id + '-title'}>{created.user.displayName} credentials</h2>
  <div className="desk-sign-in">
   <dl>
    <dt>Email</dt><dd>{created.user.email}</dd>
    <dt>Password</dt><dd className="desk-sign-in-password">{copied ? '••••-••••-••••-••••' : created.password}</dd>
   </dl>
   <button ref={copyButton} type="button" className={`desk-sign-in-copy${copied ? ' is-copied' : ''}`} disabled={copied}
    aria-label={copied ? 'Copied' : 'Copy email and password'} title={copied ? 'Copied. It cannot be copied again.' : 'Copy email and password. You can copy them once.'}
    onClick={() => { void copy() }}>
    <Icon name="copy" size={18} className="desk-sign-in-copy-icon" />
    <Icon name="check" size={18} className="desk-sign-in-check-icon" />
   </button>
  </div>
  {error && <p className="confirm-dialog-error" role="alert">{error}</p>}
  <span className="visually-hidden" aria-live="polite">{copied ? 'Copied to the clipboard.' : ''}</span>
  <div className="confirm-dialog-actions">
   <Button onClick={onClose}>Done</Button>
  </div>
 </dialog>, document.body)
}
