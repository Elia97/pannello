import { generateKeyPairSync } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { Browser } from 'happy-dom'

import { createLinkToken, readAccessConfig, SESSION_COOKIE } from '../src/access.ts'

const [siteArg, port = '4399'] = process.argv.slice(2)
if (!siteArg) throw new Error('uso: form-submits.ts <cartella del sito costruito> [porta]')
const site = resolve(siteArg)
const origin = `http://localhost:${port}`
const editor = 'editor@example.com'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  HOST: 'localhost',
  PORT: port,
  PANEL_SESSION_SECRET: 'pack-test-secret-of-at-least-32-characters',
  PANEL_ALLOWED_EMAILS: editor,
  PANEL_EMAIL_FROM: 'panel@example.com',
  PANEL_GITHUB_APP_ID: '1',
  PANEL_GITHUB_INSTALLATION_ID: '2',
  PANEL_GITHUB_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  PANEL_GITHUB_REPO: 'owner/site',
})

function listing(expression: string) {
  const folder = join(site, expression.slice(expression.indexOf(':') + 1))
  const files = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((item) => item.isFile()) : []
  return files.map(({ name }) => ({
    name,
    type: 'blob',
    object: { oid: 'blob', text: readFileSync(join(folder, name), 'utf8') },
  }))
}

function github(path: string, body: string): unknown {
  if (path.endsWith('/access_tokens')) return { token: 'token', expires_at: '2999-01-01T00:00:00Z' }
  if (path === '/graphql')
    return { data: { repository: { object: { entries: listing(JSON.parse(body).variables.expression) } } } }
  if (path === '/repos/owner/site/git/ref/heads/main') return { object: { sha: 'head' } }
  const file = join(site, path.replace('/repos/owner/site/contents/', ''))
  return path.includes('/contents/') && existsSync(file)
    ? { content: readFileSync(file).toString('base64'), sha: 'blob' }
    : undefined
}

const network = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.origin !== 'https://api.github.com') return network(input, init)
  const answer = github(url.pathname, String(init?.body))
  return Response.json(answer ?? { message: 'Not Found' }, { status: answer ? 200 : 404 })
}

await import(pathToFileURL(join(site, 'dist/server/entry.mjs')).href)

const access = readAccessConfig()
if (!access) throw new Error('accesso non configurato')
const link = createLinkToken(access, editor)
const login = `/pannello/accesso?link=${encodeURIComponent(link)}`

async function openSession(): Promise<string> {
  const page = await (await network(origin + login)).text()
  const action = /<form\b[^>]* action="([^"]+)"/.exec(page)?.[1]
  if (!action) throw new Error('la pagina del link non ha il modulo d’accesso')
  const response = await network(new URL(action, origin + login), {
    method: 'POST',
    headers: { origin },
    body: new URLSearchParams({ link }),
    redirect: 'manual',
  })
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(SESSION_COOKIE))
  if (!cookie) throw new Error(`l’accesso non apre la sessione: ${response.status}`)
  return cookie.split(';')[0] ?? ''
}

async function submit(path: string, action: string, cookie: string, strip: boolean): Promise<string> {
  const response = await network(origin + path, { headers: { cookie }, redirect: 'manual' })
  if (response.status !== 200) throw new Error(`${path} risponde ${response.status}`)
  const html = await response.text()
  const requests: string[] = []
  const browser = new Browser({
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
      fetch: {
        interceptor: {
          beforeAsyncRequest: async ({ request, window }) => {
            const { pathname, searchParams } = new URL(request.url)
            if (searchParams.get('_action') === action) requests.push(request.method)
            if (!pathname.startsWith('/_astro/')) return new window.Response('')
            // happy-dom 21 riscrive solo il primo import.meta di un'espressione, e il modulo del ClientRouter non si compila.
            const script = await (await network(request.url)).text()
            return new window.Response(script.replaceAll('import.meta.url', JSON.stringify(request.url)))
          },
        },
      },
    },
  })
  const page = browser.newPage()
  page.url = origin + path
  page.content = strip ? html.replaceAll(' data-astro-reload', '') : html
  await page.waitUntilComplete()
  const form = [...page.mainFrame.document.querySelectorAll('form')].find((item) =>
    item.getAttribute('action')?.includes(`_action=${action}`),
  )
  const button = form?.querySelector('button[type="submit"]')
  if (!form || !button) throw new Error(`${path} non ha il modulo di ${action}`)
  for (const field of form.querySelectorAll('input[required]')) field.setAttribute('value', editor)
  button.dispatchEvent(new page.mainFrame.window.MouseEvent('click', { bubbles: true, cancelable: true }))
  await page.waitUntilComplete()
  await browser.close()
  return requests.join(', ') || 'nessuna richiesta'
}

const session = await openSession()
const section = '/pannello?page=homepage&section=hero&lang=it'
const forms = [
  ['Invia il link', '/pannello/accesso', 'panel.requestLink', ''],
  ['Entra', login, 'panel.signIn', ''],
  ['Salva', section, 'panel.save', session],
  ['Pubblica', section, 'panel.publish', session],
  ['Togli', '/pannello?collection=services&entry=web&lang=it&remove', 'panel.removeEntry', session],
  ['Esci', section, 'panel.signOut', session],
] as const

let failed = false
for (const [name, path, action, cookie] of forms) {
  const kept = await submit(path, action, cookie, false)
  // Senza l'attributo il modulo deve partire in GET: è la prova che il ClientRouter è nella pagina.
  const stripped = await submit(path, action, cookie, true)
  const passed = kept === 'POST' && stripped === 'GET'
  failed ||= !passed
  console.log(`${passed ? '✓' : '✗'} ${name}: parte in ${kept}, senza data-astro-reload in ${stripped}`)
}
process.exit(failed ? 1 : 0)
