import { PageBand } from '@/components/layout/PageBand'
import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import {
  useProfile,
  useCompleteOnboarding,
  useUpdateName,
} from '@/features/profile/api'
import { AvatarEditor } from '@/features/profile/AvatarEditor'
import { DisplayNameEditor, DISPLAY_NAME_HINT } from '@/features/profile/DisplayNameEditor'
import { EmailPrefsEditor } from '@/features/profile/EmailPrefsEditor'
import { ExistingAccountNotice } from '@/features/profile/SignInMethods'
import { LinksEditor } from '@/features/profile/LinksEditor'
import { ApiError } from '@/lib/api'
import { usePageTitle } from '@/lib/page-title'

const STEPS = ['Name', 'Photo', 'Public profile', 'Notifications'] as const

/**
 * One-time post-signup walkthrough. Guides a new researcher through the four
 * things worth setting up front — display name, avatar, public links, email
 * notifications — then marks them onboarded and drops them on the dashboard.
 */
export function WelcomePage() {
  usePageTitle('Welcome')
  const navigate = useNavigate()
  // The page they were heading for when first-time setup stepped in.
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/dashboard'
  const qc = useQueryClient()
  const { data: profile, isLoading } = useProfile()
  const complete = useCompleteOnboarding()
  const [step, setStep] = useState(0)
  // Step 1's name is saved by Continue; steps 3 and 4 also flush unsaved drafts on Continue/Finish.
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [stepError, setStepError] = useState('')
  const [savingStep, setSavingStep] = useState(false)
  const updateName = useUpdateName()
  const stepSaveRef = useRef<(() => Promise<boolean>) | null>(null)

  const trimmedName = nameDraft === null ? null : nameDraft.trim()
  const nameTooShort = step === 0 && trimmedName !== null && trimmedName.length < 3

  async function next() {
    setStepError('')
    if (step === 0 && trimmedName !== null && profile && trimmedName !== profile.name) {
      if (trimmedName.length < 3) {
        setStepError('Display name must be at least 3 characters.')
        return
      }
      try {
        await updateName.mutateAsync(trimmedName)
      } catch (e) {
        setStepError(e instanceof ApiError ? e.message : 'Could not save your name.')
        return
      }
    }
    if (stepSaveRef.current) {
      setSavingStep(true)
      const ok = await stepSaveRef.current()
      setSavingStep(false)
      if (!ok) return
    }
    setStep((s) => s + 1)
  }

  async function finish(saveCurrent = false) {
    setStepError('')
    if (saveCurrent && stepSaveRef.current) {
      setSavingStep(true)
      const ok = await stepSaveRef.current()
      setSavingStep(false)
      if (!ok) return
    }
    try {
      await complete.mutateAsync()
      // Ensure the onboarded flag is fresh before the RequireAuth gate re-reads it,
      // otherwise the stale (onboarded=false) cache bounces us straight back here.
      await qc.refetchQueries({ queryKey: ['profile'] })
      navigate(from, { replace: true })
    } catch (e) {
      setStepError(e instanceof ApiError ? e.message : 'Could not finish setup. Please try again.')
    }
  }

  if (isLoading || !profile) {
    return <div className="py-16 text-center text-sm text-muted-foreground">Loading…</div>
  }

  const isLast = step === STEPS.length - 1
  const busy = updateName.isPending || savingStep

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <PageBand bleed>
        <h1 className="font-display text-[2rem] font-semibold leading-tight">Welcome. Set up your profile</h1>
        <p className="mt-2 max-w-2xl text-[0.9375rem] leading-relaxed text-band-ink/80">
          Four quick steps that help teammates recognise and reach you. Everything is optional
          and can be changed later in your profile.
        </p>
      </PageBand>
      <div className="max-w-2xl">
        {step === 0 && <ExistingAccountNotice connected={profile.signInMethods} />}
        {/* A real sequence, so the steps are numbered. */}
        <ol className="grid grid-cols-4 gap-2" aria-label="Setup steps">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? 'step' : undefined}>
              <span
                className={`block h-1 rounded-full ${i <= step ? 'bg-brand' : 'bg-line'}`}
                aria-hidden
              />
              <span
                className={`mt-2 flex items-center gap-1 text-xs ${
                  i === step ? 'font-semibold text-ink' : 'text-muted-foreground'
                }`}
              >
                {i < step && <Check className="h-3 w-3 text-brand-deep" aria-hidden />}
                {i + 1}. {label}
              </span>
            </li>
          ))}
        </ol>

        <section className="mt-6 rounded-lg border border-line bg-card p-6">
          {step === 0 && (
            <div>
              <StepIntro title="Your display name" hint={DISPLAY_NAME_HINT} />
              <DisplayNameEditor current={profile.name} onDraftChange={setNameDraft} />
            </div>
          )}
          {step === 1 && (
            <div>
              <StepIntro
                title="Picture"
                hint="Pick an emoji or upload a photo. It appears next to your name on study teams."
              />
              <AvatarEditor current={profile.image} name={profile.name} />
            </div>
          )}
          {step === 2 && (
            <div>
              <StepIntro
                title="Public links"
                hint={`Shown next to your name so collaborators can find and credit you. Add only what you’re happy to share.${
                  profile.orcid && !profile.links.orcid
                    ? ' We filled in the ORCID iD you signed in with; clear it to keep it private.'
                    : ''
                }`}
              />
              <LinksEditor initial={profile.links} orcid={profile.orcid} prefillOrcid saveRef={stepSaveRef} />
            </div>
          )}
          {step === 3 && (
            <div>
              <StepIntro
                title="Email notifications"
                hint={`${
                  profile.notificationEmail
                    ? 'We filled in the address from your sign-in; any address works.'
                    : 'Your sign-in didn’t share an address. Add one if you want emails.'
                } Everything also appears in your dashboard.`}
              />
              <EmailPrefsEditor
                initialEmail={profile.notificationEmail}
                initialPrefs={profile.emailPrefs}
                saveRef={stepSaveRef}
              />
            </div>
          )}
        </section>

        {stepError && <p className="mt-3 text-sm text-destructive">{stepError}</p>}
        <div className="mt-5 flex items-center justify-between">
          <button
            onClick={() => void finish(false)}
            disabled={complete.isPending}
            className="text-sm text-muted-foreground underline hover:text-ink disabled:opacity-60"
          >
            Skip setup
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                disabled={busy}
                className="btn-secondary px-4 py-2"
              >
                Back
              </button>
            )}
            {isLast ? (
              <button
                onClick={() => void finish(true)}
                disabled={complete.isPending || busy}
                className="btn-primary px-4 py-2"
              >
                {complete.isPending || savingStep ? 'Finishing…' : from === '/dashboard' ? 'Go to your dashboard' : 'Finish'}
              </button>
            ) : (
              <button
                onClick={() => void next()}
                disabled={busy || nameTooShort}
                className="btn-primary px-4 py-2"
              >
                {busy ? 'Saving…' : step === 0 ? 'Save and continue' : 'Continue'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function StepIntro({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mb-4">
      <h2 className="section-title text-lg">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  )
}
