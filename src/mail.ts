import type { AccessConfig } from './access.ts'
import { messages } from './messages.ts'
import type { PanelTheme } from './theme.ts'

const BREVO_EMAIL_API = 'https://api.brevo.com/v3/smtp/email'
const REQUEST_TIMEOUT_MS = 8_000

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char)
}

interface MailOptions {
  dev: boolean
  theme: PanelTheme
}

function accessMail(link: string, { name, accent, accentForeground }: PanelTheme): string {
  const button = `display:inline-block;padding:8px 14px;border-radius:10px;background:${accent};color:${accentForeground};font-weight:500;text-decoration:none`
  return [
    '<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:24px">',
    `<p>${escapeHtml(messages.mailIntro(name))}</p>`,
    `<p><a href="${escapeHtml(link)}" style="${button}">${messages.mailButton}</a></p>`,
    `<p style="color:#737373;font-size:14px;line-height:20px">${messages.mailIgnore}</p>`,
    '</div>',
  ].join('')
}

export async function sendAccessLink(
  config: AccessConfig,
  email: string,
  link: string,
  { dev, theme }: MailOptions,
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
        htmlContent: accessMail(link, theme),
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
