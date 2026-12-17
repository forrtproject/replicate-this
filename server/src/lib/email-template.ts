import { config } from '@/lib/env'

export function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export interface Email {
  subject: string
  text: string
  html: string
}

const GREEN = '#1a7f4e'
const RED = '#b3261e'
const MUTED = 'color:#6b7263;'

/** The one layout every email shares. Inline styles only, as mail clients drop the rest. */
export function renderEmail(opts: {
  subject: string
  eyebrow?: string
  heading: string
  /** Body as HTML (already escaped) and its plain-text equivalent. */
  html: string
  text: string
  buttons: { label: string; href: string; danger?: boolean }[]
  /** Small print under the buttons. */
  note?: { html: string; text: string }
  /** False for the shared inbox, which has no profile to manage emails in. */
  manageLink: boolean
}): Email {
  const profile = `${config.webAppUrl}/profile`
  const buttons = opts.buttons
    .map(
      (b) =>
        `<a href="${escapeHtml(b.href)}" style="display:inline-block;padding:10px 22px;margin-right:10px;border-radius:6px;background:${b.danger ? RED : GREEN};color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">${escapeHtml(b.label)}</a>`,
    )
    .join('')
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:#f6f7f4;padding:24px;">
  <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e3e6de;border-radius:10px;padding:28px;">
    <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;${MUTED}">${escapeHtml(opts.eyebrow ?? 'Replicate This')}</p>
    <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#1f241c;">${escapeHtml(opts.heading)}</h1>
    ${opts.html}
    <div style="margin-top:24px;">${buttons}</div>
    ${opts.note ? `<p style="margin:14px 0 0;font-size:12px;${MUTED}">${opts.note.html}</p>` : ''}
    ${
      opts.manageLink
        ? `<hr style="margin:22px 0;border:none;border-top:1px solid #e3e6de;">
    <p style="margin:0;font-size:12px;${MUTED}"><a href="${escapeHtml(profile)}" style="color:${GREEN};">Manage which emails you get</a>, or turn them off.</p>`
        : ''
    }
  </div>
</div>`
  const text = [
    opts.heading,
    '',
    opts.text,
    '',
    ...opts.buttons.map((b) => `${b.label}: ${b.href}`),
    ...(opts.note ? ['', opts.note.text] : []),
    ...(opts.manageLink ? ['', `Manage which emails you get, or turn them off: ${profile}`] : []),
  ].join('\n')
  return { subject: opts.subject.replace(/\s+/g, ' '), text, html }
}
