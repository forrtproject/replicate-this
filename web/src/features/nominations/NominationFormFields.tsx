import { cloneElement, useEffect, useId, useRef } from 'react'
import { Link2, Plus, X } from 'lucide-react'
import {
  DISCIPLINES,
  AVAILABILITY_OPTIONS,
  type AvailabilityKey,
  type VerificationType,
} from '@/types'
import { JournalList } from './JournalList'
import type { AvailabilityLinks } from './links'

/** The nomination fields shared by the submit and edit forms. */
export interface NominationFormValues {
  discipline: string
  disciplineOther: string
  verificationType: VerificationType
  justification: string
  dataLocation: string
  robustnessChecks: string
  designDeviations: string
  availability: AvailabilityKey[]
  availabilityLinks: AvailabilityLinks
  replicationWorkshop: boolean
  experimentalResearch: boolean
  computationalResearch: boolean
}

export function NominationFormFields({
  values,
  onChange,
}: {
  values: NominationFormValues
  onChange: (values: NominationFormValues) => void
}) {
  const set = (patch: Partial<NominationFormValues>) => onChange({ ...values, ...patch })

  const isReproduction =
    values.verificationType === 'reproduction' || values.verificationType === 'both'
  const isReplication =
    values.verificationType === 'replication' || values.verificationType === 'both'

  function toggleAvailability(key: AvailabilityKey) {
    set({
      availability: values.availability.includes(key)
        ? values.availability.filter((k) => k !== key)
        : [...values.availability, key],
    })
  }

  return (
    <>
      <Field label="Discipline" required>
        <select
          value={values.discipline}
          onChange={(e) => set({ discipline: e.target.value })}
          required
          className="input"
        >
          <option value="" disabled>
            Select discipline
          </option>
          {DISCIPLINES.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </Field>

      {values.discipline === 'Other' && (
        <Field label="Please specify the discipline" required>
          <input
            value={values.disciplineOther}
            onChange={(e) => set({ disciplineOther: e.target.value })}
            required
            minLength={2}
            maxLength={80}
            placeholder="e.g. Political Science"
            className="input"
          />
        </Field>
      )}

      <h2 className="section-title border-t border-line pt-6 text-lg">Kind of check</h2>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          What kind of second look? <span className="font-normal text-muted-foreground">(required)</span>
        </legend>
        <div className="space-y-2.5">
          {(
            [
              ['replication', 'Replication', 'Run the study again with new data and the same methods.'],
              [
                'reproduction',
                'Reproduction',
                'Re-run the original analysis on the original data or code (including computational and simulation studies), and/or vary it to check whether the results are robust.',
              ],
              ['both', 'Either, or not sure', 'Leave it to the team that takes it on.'],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="verificationType"
                value={value}
                checked={values.verificationType === value}
                onChange={() => set({ verificationType: value })}
                className="mt-1 accent-[var(--color-brand)]"
              />
              <span>
                {label}
                <span className="block text-[0.8125rem] text-muted-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <h2 className="section-title border-t border-line pt-6 text-lg">The case for a second look</h2>
      <Field
        label="Why revisit this?"
        required
        hint="Shown first on the study’s page. For example: it is highly cited, informs policy, the result was surprising, or the evidence is thin. At least 20 characters."
      >
        <textarea
          value={values.justification}
          onChange={(e) => set({ justification: e.target.value })}
          required
          minLength={20}
          rows={4}
          className="input"
        />
      </Field>


      {(isReproduction || values.robustnessChecks.trim() !== '') && (
      <Field
        label="Suggested robustness checks"
        optional
        hint="For the reproduction: alternative analyses worth trying."
      >
        <textarea
          value={values.robustnessChecks}
          onChange={(e) => set({ robustnessChecks: e.target.value })}
          rows={2}
          className="input"
        />
      </Field>
      )}

      {(isReplication || values.designDeviations.trim() !== '') && (
        <Field
          label="Suggested changes to the design"
          optional
          hint="For the replication: how the new study should differ from the original, if at all."
        >
          <textarea
            value={values.designDeviations}
            onChange={(e) => set({ designDeviations: e.target.value })}
            rows={2}
            className="input"
          />
        </Field>
      )}

      <h2 className="section-title border-t border-line pt-6 text-lg">Materials and tags</h2>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          What’s openly available?{' '}
          <span className="font-normal text-muted-foreground">(check all that apply)</span>
        </legend>
        <div className="space-y-3">
          {AVAILABILITY_OPTIONS.map((o) => {
            const checked = values.availability.includes(o.key)
            return (
              <div key={o.key}>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAvailability(o.key)}
                    className="mt-0.5 accent-[var(--color-brand)]"
                  />
                  <span>
                    {o.label}
                    <span className="block text-[0.8125rem] text-muted-foreground">{o.hint}</span>
                  </span>
                </label>
                {checked && (
                  <LinkInputs
                    label={o.label.toLowerCase()}
                    multiple={o.multiLink}
                    links={values.availabilityLinks[o.key] ?? []}
                    onChange={(links) =>
                      set({ availabilityLinks: { ...values.availabilityLinks, [o.key]: links } })
                    }
                  />
                )}
              </div>
            )
          })}
        </div>
      </fieldset>

      <Field
        label="Other resources"
        optional
        hint="Anything useful not linked above, such as a project page or supplementary files."
      >
        <input
          value={values.dataLocation}
          onChange={(e) => set({ dataLocation: e.target.value })}
          placeholder="https://osf.io/…"
          className="input"
        />
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          Tags <span className="font-normal text-muted-foreground">(check all that apply)</span>
        </legend>
        <div className="space-y-2">
          <TagCheckbox
            checked={values.replicationWorkshop}
            onChange={(checked) => set({ replicationWorkshop: checked })}
            label="Suits a one-day workshop"
            hint="A team could replicate or reproduce it in a day."
          />
          <TagCheckbox
            checked={values.experimentalResearch}
            onChange={(checked) => set({ experimentalResearch: checked })}
            label="Experimental research"
            hint="The study manipulates conditions rather than observing them."
          />
          <TagCheckbox
            checked={values.computationalResearch}
            onChange={(checked) => set({ computationalResearch: checked })}
            label="Computational research"
            hint="The results come from simulations or models, not from collected data."
          />
        </div>
      </fieldset>


    </>
  )
}

const MAX_LINKS = 10

function LinkInputs({
  label,
  links,
  multiple = false,
  onChange,
}: {
  label: string
  links: string[]
  multiple?: boolean
  onChange: (links: string[]) => void
}) {
  const rows = links.length > 0 ? links : ['']
  const labelId = useId()
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const focusNext = useRef<number | null>(null)

  useEffect(() => {
    if (focusNext.current === null) return
    inputs.current[focusNext.current]?.focus()
    focusNext.current = null
  }, [links])

  function add() {
    const blank = rows.findIndex((r) => !r.trim())
    if (blank !== -1) {
      inputs.current[blank]?.focus()
      return
    }
    focusNext.current = rows.length
    onChange([...rows, ''])
  }

  function remove(i: number) {
    focusNext.current = Math.max(0, i - 1)
    onChange(rows.filter((_, j) => j !== i))
  }

  return (
    <div role="group" aria-labelledby={labelId} className="mt-2 pl-6">
      <p id={labelId} className="mb-1 text-xs font-medium">
        {multiple ? 'Links' : 'Link'} to {label}{' '}
        <span className="font-normal text-muted-foreground">(optional)</span>
      </p>
      <div className="divide-y divide-line rounded-lg border border-input bg-card">
        {rows.map((url, i) => (
          <div
            key={i}
            className="flex items-center outline-ring has-[input:focus]:rounded-[7px] has-[input:focus]:outline-2"
          >
            <Link2 className="ml-3 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              ref={(el) => {
                inputs.current[i] = el
              }}
              type="url"
              value={url}
              onChange={(e) => onChange(rows.map((r, j) => (j === i ? e.target.value : r)))}
              placeholder="https://"
              aria-label={rows.length > 1 ? `Link ${i + 1} to ${label}` : `Link to ${label}`}
              className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-base outline-none sm:h-10 sm:text-sm"
            />
            {(rows.length > 1 || url) && (
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={rows.length > 1 ? `Remove link ${i + 1} to ${label}` : `Clear link to ${label}`}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:h-10 sm:w-10"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        ))}
        {multiple && rows.length < MAX_LINKS && (
          <button
            type="button"
            onClick={add}
            aria-label={`Add another link to ${label}`}
            className="flex h-11 w-full items-center gap-2.5 rounded-b-[7px] bg-row-hover px-3 text-sm font-medium text-brand transition-colors hover:bg-brand-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:h-10"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            Add another link
          </button>
        )}
      </div>
    </div>
  )
}

// The whole row is the label, so the hit area clears the 24px minimum target.
function TagCheckbox({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  hint: string
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 accent-[var(--color-brand)]"
      />
      <span>
        {label}
        <span className="block text-[0.8125rem] text-muted-foreground">{hint}</span>
      </span>
    </label>
  )
}

/** Live list of journals the resulting study could go to, for the form's sidebar. */
export function JournalPreview({ values }: { values: NominationFormValues }) {
  return (
    <section className="mt-4 rounded-lg border border-band-line bg-band p-5 text-sm" aria-labelledby="journals">
      <h2 id="journals" className="label">
        Where the result could be published
      </h2>
      {!values.discipline ? (
        <p className="mt-2 text-muted-foreground">Choose a discipline to see the list.</p>
      ) : (
        <>
          <JournalList nomination={values} className="mt-2 space-y-1 text-ink/85" />
          <p className="mt-2 text-xs text-muted-foreground">Updates as you fill in the form.</p>
        </>
      )}
    </section>
  )
}

/**
 * A labelled form control. The hint is linked as the control's description,
 * not folded into its label, so screen readers announce a short name ("Title")
 * followed by the guidance. Expects a single input, select or textarea child.
 */
export function Field({
  label,
  hint,
  required = false,
  optional = false,
  children,
}: {
  label: string
  hint?: string
  /** Shows "(required)" after the label; the control itself carries `required`. */
  required?: boolean
  /** Shows "(optional)" after the label. */
  optional?: boolean
  children: React.ReactElement<{ id?: string; 'aria-describedby'?: string }>
}) {
  const id = useId()
  const hintId = `${id}-hint`
  const describedBy =
    [children.props['aria-describedby'], hint && hintId].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required && <span className="font-normal text-muted-foreground"> (required)</span>}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {cloneElement(children, { id, 'aria-describedby': describedBy })}
      {hint && (
        <p id={hintId} className="mt-1 text-[0.8125rem] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
