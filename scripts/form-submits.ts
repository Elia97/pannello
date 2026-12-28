import process from 'node:process'
import { Browser } from 'happy-dom'

import { editor, loginLink, network, openSession, origin } from './built-site.ts'

const login = loginLink().slice(origin.length)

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

const { cookie: session } = await openSession()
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
