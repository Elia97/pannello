import type { AccessConfig } from './access.ts'
import { messages } from './messages.ts'

const BREVO_EMAIL_API = 'https://api.brevo.com/v3/smtp/email'
const REQUEST_TIMEOUT_MS = 8_000

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char)
}

interface MailOptions {
  dev: boolean
}

export async function sendAccessLink(
  config: AccessConfig,
  email: string,
  link: string,
  { dev }: MailOptions,
): Promise<void> {
  if (!config.brevoKey) {
    if (dev) console.info(`[panel:access] BREVO_API_KEY unset, access link for ${email}: ${link}`)
    else console.error('[panel:access] BREVO_API_KEY unset: no access link sent')
    return
  }
  try {
    const response = await fetch(BREVO_EMAIL_API, {
      method: 'POST',
      headers: { 'api-key': config.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: messages.mailSender, email: config.from },
        to: [{ email }],
        subject: messages.mailSubject,
        htmlContent: messages.mailBody(escapeHtml(link)),
        tags: ['pannello-accesso'],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) {
      const detail = await response.text()
      console.error(`[panel:access] Brevo ${response.status}: ${detail.slice(0, 300)}`)
    }
  } catch (error) {
    console.error('[panel:access] Brevo request failed:', error)
  }
}
