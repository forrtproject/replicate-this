import { useEffect, useMemo, useState, type RefObject } from 'react'
import { ApiError } from '@/lib/api'
import { isValidEmail } from '@/lib/utils'
import { EMAIL_PREF_OPTIONS, type EmailPrefs } from '@/types'
import { useUpdateEmailPrefs } from './api'

/**
 * Notification email and per-category preferences editor, shared by ProfilePage
 * and WelcomePage. Pass `saveRef` when a parent flow (like Welcome) should save
 * unsaved edits automatically before advancing.
 */
export function EmailPrefsEditor({
  initialEmail,
  initialPrefs,
  isMaintainer = false,
  saveRef,
}: {
  initialEmail: string
  initialPrefs: EmailPrefs
  isMaintainer?: boolean
  saveRef?: RefObject<(() => Promise<boolean>) | null>
}) {
  const update = useUpdateEmailPrefs()
  const [email, setEmail] = useState(initialEmail)
  const [prefs, setPrefs] = useState<EmailPrefs>(initialPrefs)
  const [savedEmail, setSavedEmail] = useState(initialEmail)
  const [savedPrefs, setSavedPrefs] = useState<EmailPrefs>(initialPrefs)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const options = useMemo(
    () => EMAIL_PREF_OPTIONS.filter((o) => !o.maintainerOnly || isMaintainer),
    [isMaintainer],
  )
  const emailValid = isValidEmail(email)
  const dirty =
    email.trim() !== savedEmail.trim() ||
    options.some((o) => (prefs[o.key] === true) !== (savedPrefs[o.key] === true))

  async function save(): Promise<boolean> {
    setError('')
    if (!emailValid) {
      setError('Enter a valid email address first.')
      return false
    }
    try {
      const submittedEmail = email
      const submittedPrefs = { ...prefs }
      const trimmed = submittedEmail.trim()
      await update.mutateAsync({ email: trimmed, prefs: submittedPrefs })
      setEmail((current) => (current === submittedEmail ? trimmed : current))
      setSavedEmail(trimmed)
      setSavedPrefs(submittedPrefs)
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
      return true
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save your email settings.')
      return false
    }
  }

  useEffect(() => {
    if (!saveRef) return
    saveRef.current = async () => {
      if (!dirty) return true
      return save()
    }
    return () => {
      saveRef.current = null
    }
  })

  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Send emails to</span>
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@university.edu"
          className="input max-w-80"
        />
      </label>

      {!emailValid ? (
        <p className="text-sm text-muted-foreground">
          {savedEmail
            ? 'Enter a valid address to save notification settings. Your saved settings remain active until then.'
            : 'Email notifications are off. Add an address to choose what to receive.'}
        </p>
      ) : (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Email me about</legend>
          <div className="space-y-2.5">
            {options.map((o) => (
              <label key={o.key} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={prefs[o.key] === true}
                  onChange={(e) => setPrefs((p) => ({ ...p, [o.key]: e.target.checked }))}
                  className="mt-1 accent-[var(--color-brand)]"
                />
                <span>
                  {o.label}
                  <span className="block text-xs text-muted-foreground">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => void save()}
          disabled={update.isPending || !emailValid || !dirty}
          title={emailValid ? undefined : 'Enter a valid email address first.'}
          className="btn-primary"
        >
          {update.isPending ? 'Saving…' : 'Save email settings'}
        </button>
        <span role="status" className="text-sm text-brand-deep">
          {saved ? 'Saved' : ''}
        </span>
      </div>
    </div>
  )
}
