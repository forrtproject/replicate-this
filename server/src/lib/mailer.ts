import nodemailer from 'nodemailer'
import { config } from '@/lib/env'

const smtp =
  config.smtp.user && config.smtp.pass
    ? nodemailer.createTransport({
        // Reuses one connection; Gmail throttles a burst of separate logins.
        pool: true,
        maxConnections: 1,
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.port === 465,
        requireTLS: config.isProd,
        auth: { user: config.smtp.user, pass: config.smtp.pass },
        // The defaults run to minutes, and requests wait for the send.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      })
    : null

/**
 * Best-effort transactional email: SMTP (e.g. Gmail) when SMTP_USER and SMTP_PASS
 * are set, otherwise Postmark. With neither it no-ops and logs, so callers never break.
 * Returns true only when an email was actually accepted.
 */
export async function sendEmail(opts: {
  to: string
  subject: string
  text: string
  // Optional rich body; the plain-text version is always sent as fallback.
  html?: string
}): Promise<boolean> {
  if (smtp) {
    try {
      await smtp.sendMail({
        // Gmail rewrites any other sender to the signed-in account.
        from: { name: 'Replicate This', address: config.smtp.user },
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html,
      })
      return true
    } catch (err) {
      console.error('[email] SMTP send failed', err)
      return false
    }
  }
  if (!config.postmark.token) {
    console.log(`[email:stub] to=${opts.to} subject="${opts.subject}"`)
    return false
  }
  try {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Postmark-Server-Token': config.postmark.token,
      },
      body: JSON.stringify({
        From: config.postmark.from,
        To: opts.to,
        Subject: opts.subject,
        TextBody: opts.text,
        ...(opts.html ? { HtmlBody: opts.html } : {}),
        MessageStream: 'outbound',
      }),
    })
    if (!res.ok) {
      console.error(`[email] Postmark returned ${res.status}`)
      return false
    }
    return true
  } catch (err) {
    console.error('[email] send failed', err)
    return false
  }
}
