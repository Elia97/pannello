import { createHash } from 'node:crypto'
import process from 'node:process'

import { client, editor, loginLink, network, openSession, origin } from './built-site.ts'
import { writes } from './fake-github.ts'
import { call, check, LEGACY, MODERN, resource, resultOf } from './mcp-call.ts'

const callback = 'https://claude.ai/api/mcp/auth_callback'
const verifier = 'pack-test-verifier-of-at-least-43-characters-long'

const refused = await call('tools/list', {}, MODERN, {})
const metadataUrl = /resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate') ?? '')?.[1]
check(refused.status === 401 && metadataUrl !== undefined, 'senza token manca il 401 con i metadati', refused.status)
const protectedResource = await (await network(metadataUrl ?? '')).json()
check(protectedResource.resource === resource, 'la risorsa non è l’indirizzo del connettore', protectedResource)
const [issuer] = protectedResource.authorization_servers
const server = await (await network(`${issuer}/.well-known/oauth-authorization-server`)).json()
check(server.issuer === origin && server.client_id_metadata_document_supported, 'metadati del server', server)
for (const path of ['oauth-protected-resource', 'oauth-authorization-server/pannello/mcp']) {
  check((await network(`${origin}/.well-known/${path}`)).ok, `/.well-known/${path} non risponde`)
}
console.log('✓ il 401 porta ai metadati, e i metadati alle rotte')

const request = new URLSearchParams({
  response_type: 'code',
  client_id: client.client_id,
  redirect_uri: callback,
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  code_challenge_method: 'S256',
  state: 'a state & more',
  resource,
})
const authorizeUrl = `${server.authorization_endpoint}?${request}`
const outside = await network(authorizeUrl, { redirect: 'manual' })
const login = new URL(outside.headers.get('location') ?? '', origin)
check(login.pathname === '/pannello/accesso', 'senza sessione non si passa dall’accesso', login.href)
const { cookie, location } = await openSession(loginLink(login.searchParams.get('autorizza') ?? undefined))
check(new URL(location, origin).href === authorizeUrl, 'dopo l’accesso non si torna alla richiesta', location)
const consent = await (await network(authorizeUrl, { headers: { cookie } })).text()
for (const text of [editor, 'claude.ai', 'Autorizza']) check(consent.includes(text), `il consenso non dice «${text}»`)
console.log('✓ chi non è entrato passa dal link e torna alla richiesta')

function target(html: string): string {
  const action = /<form\b[^>]* action="([^"]*)"/.exec(html)?.[1]
  check(action !== undefined, 'il modulo del consenso non dice dove invia')
  return (action ?? '').replaceAll('&#38;', '&').replaceAll('&amp;', '&')
}

const stray = new URLSearchParams(request)
stray.set('redirect_uri', 'https://evil.example/callback')
const stopped = await network(`${server.authorization_endpoint}?${stray}`, { headers: { cookie }, redirect: 'manual' })
const page = await stopped.text()
check(stopped.status === 400 && !page.includes('evil.example'), 'un ritorno sconosciuto', stopped.status)
check(!page.includes(editor), 'la pagina di rifiuto dice che Claude entra')
console.log('✓ un ritorno che il client non elenca si ferma qui')

const poisoned = `${authorizeUrl}&_action=panel.publish`
const poisonedLogin = await network(poisoned, { redirect: 'manual' })
check(!poisonedLogin.headers.get('location')?.includes('_action'), 'un’Action estranea passa dall’accesso')
const poisonedPage = await (await network(poisoned, { headers: { cookie } })).text()
const targets = [...poisonedPage.matchAll(/<form\b[^>]* action="([^"]*)"/g)].map(([, action]) => action ?? '')
check(targets.length === 2 && !targets.some((action) => action.includes('_action')), 'un’Action estranea', targets)
console.log('✓ un link esterno non fa partire un’Action dal consenso')

async function decide(decision: string): Promise<URL> {
  const page = await network(new URL(target(consent), authorizeUrl), {
    method: 'POST',
    headers: { cookie, origin },
    body: new URLSearchParams({ decision }),
    redirect: 'manual',
  })
  const refresh = /http-equiv="refresh" content="0;url=([^"]+)"/.exec(await page.text())?.[1]
  check(page.status === 200 && refresh !== undefined, 'la pagina non torna a Claude con una navigazione', page.status)
  return new URL((refresh ?? '').replaceAll('&#38;', '&').replaceAll('&amp;', '&'))
}

check((await decide('deny')).searchParams.get('error') === 'access_denied', 'Annulla non dice access_denied')
const back = await decide('allow')
check(back.href.startsWith(callback) && back.searchParams.get('state') === 'a state & more', 'il ritorno', back.href)
console.log('✓ Autorizza e Annulla tornano a Claude senza un redirect del modulo')

async function token(fields: Record<string, string>) {
  const response = await network(server.token_endpoint, {
    method: 'POST',
    body: new URLSearchParams({ client_id: client.client_id, resource, ...fields }),
  })
  return { status: response.status, body: await response.json() }
}

const exchange = {
  grant_type: 'authorization_code',
  code: back.searchParams.get('code') ?? '',
  redirect_uri: callback,
}
const wrong = await token({ ...exchange, code_verifier: `${verifier}x` })
check(wrong.status === 400 && wrong.body.error === 'invalid_grant', 'PKCE sbagliato', wrong)
const first = await token({ ...exchange, code_verifier: verifier })
check(first.status === 200 && first.body.expires_in === 3600, 'il codice non dà i token', first)
const renewed = await token({ grant_type: 'refresh_token', refresh_token: first.body.refresh_token })
check(renewed.status === 200 && renewed.body.refresh_token !== first.body.refresh_token, 'il rinnovo', renewed.status)
console.log('✓ il codice e il rinnovo danno i token, senza Origin nella richiesta')

const bearer = { authorization: `Bearer ${renewed.body.access_token}` }
check((await call('tools/list', {}, MODERN, { ...bearer, origin: 'https://evil.example' })).status === 403, 'Origin')
const swapped = { authorization: `Bearer ${renewed.body.refresh_token}` }
check((await call('tools/list', {}, MODERN, swapped)).status === 401, 'il token di rinnovo apre il connettore')
const initialize = { protocolVersion: LEGACY, capabilities: {}, clientInfo: { name: 'pack-test', version: '1.0.0' } }
check((await resultOf(await call('initialize', initialize, LEGACY, bearer))).protocolVersion === LEGACY, 'initialize')
for (const protocol of [LEGACY, MODERN]) {
  const { tools } = await resultOf(await call('tools/list', {}, protocol, bearer))
  const names = tools.map((tool: { name: string }) => tool.name).join()
  const writing = tools.filter((tool: { annotations: { readOnlyHint?: boolean } }) => !tool.annotations.readOnlyHint)
  check(names === 'list_content,read_content,save_content,preview_status', `gli strumenti (${protocol})`, names)
  check(writing.length === 1 && writing[0].annotations.destructiveHint, `le annotazioni (${protocol})`, writing)
  const listed = await resultOf(await call('tools/call', { name: 'list_content', arguments: {} }, protocol, bearer))
  const content = JSON.parse(listed.content[0].text)
  check(content.pages[0].sections[0].id === 'hero', `le pagine (${protocol})`, content)
  const services = content.collections.find((collection: { id: string }) => collection.id === 'services')
  check(services.entries[0].id === 'web', `le voci (${protocol})`, services)
  const contents = [
    { page: 'contact', section: 'intro' },
    { collection: 'posts', entry: 'hello' },
    { collection: 'offers', entry: 'launch' },
  ]
  const asked = { name: 'read_content', arguments: { contents, lang: 'en' } }
  const [text] = (await resultOf(await call('tools/call', asked, protocol, bearer))).content
  const { contents: found, schemas, unpublished } = JSON.parse(text.text)
  check(unpublished === false && found[0].values.hours === 'Mon-Fri 9-13', `i valori (${protocol})`, text)
  check(found[1].body === 'First paragraph.\n' && found[1].sha === 'blob', `il testo di una voce (${protocol})`, found)
  const { references } = schemas[found[2].schema]
  check(references.services[0].id === 'en/web', `le voci dei riferimenti (${protocol})`, references)
  const unknown = { name: 'read_content', arguments: { contents: [{ page: 'about', section: 'hero' }] } }
  const failure = await resultOf(await call('tools/call', unknown, protocol, bearer))
  check(failure.isError && failure.content[0].text.includes('homepage, contact'), `l’errore (${protocol})`, failure)
}
console.log('✓ con il token list_content e read_content rispondono nelle due generazioni del protocollo')

async function tool(name: string, args: Record<string, unknown>, protocol: string) {
  const { isError, content } = await resultOf(await call('tools/call', { name, arguments: args }, protocol, bearer))
  return { isError, text: content[0].text }
}

for (const protocol of [LEGACY, MODERN]) {
  writes.length = 0
  const none = await tool('preview_status', {}, protocol)
  check(JSON.parse(none.text).state === 'none', `un’anteprima senza modifiche (${protocol})`, none)
  const intro = { page: 'contact', section: 'intro', lang: 'en', sha: 'blob' }
  const wrong = await tool('save_content', { contents: [{ ...intro, values: { hours: null, x: 1 } }] }, protocol)
  check(wrong.isError && wrong.text.includes('- x: ') && writes.length === 0, `un campo sbagliato (${protocol})`, wrong)
  const contents = [
    { ...intro, values: { hours: 'Mon-Sat 9-13' } },
    { collection: 'services', entry: 'app', create: true, values: { title: 'App' } },
  ]
  const done = await tool('save_content', { contents }, protocol)
  check(!done.isError && JSON.parse(done.text).panel === `${origin}/pannello`, `il salvataggio (${protocol})`, done)
  const commits = writes.filter(({ call }) => call.endsWith('/git/commits'))
  const message = String(commits[0]?.body.message)
  check(commits.length === 1 && message.startsWith('fix(content): 3 file salvati da Claude'), 'il commit', commits)
  const preview = JSON.parse((await tool('preview_status', {}, protocol)).text)
  check(preview.state === 'ready' && preview.url === 'https://preview.example', `l’anteprima (${protocol})`, preview)
}
console.log('✓ save_content fa un commit solo, e preview_status dà l’anteprima, nelle due generazioni')
process.exit(0)
