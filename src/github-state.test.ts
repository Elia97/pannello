import { describe, expect, it } from 'vitest'

import { previewFrom, requiresCi } from './github-state.ts'

describe('requiresCi', () => {
  it('vuole una regola di controlli obbligatori che contiene ci', () => {
    expect(requiresCi([])).toBe(false)
    expect(requiresCi([{ type: 'deletion' }, { type: 'required_status_checks' }])).toBe(false)
    const lint = { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'lint' }] } }
    expect(requiresCi([lint])).toBe(false)
    const ci = { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci' }] } }
    expect(requiresCi([{ type: 'pull_request' }, ci])).toBe(true)
  })
})

describe('previewFrom', () => {
  it('pronta solo con il successo e l’indirizzo, fallita su errore, altrimenti in preparazione', () => {
    expect(previewFrom(undefined)).toEqual({ state: 'pending' })
    expect(previewFrom({ state: 'in_progress' })).toEqual({ state: 'pending' })
    expect(previewFrom({ state: 'success' })).toEqual({ state: 'pending' })
    expect(previewFrom({ state: 'failure' })).toEqual({ state: 'failed' })
    expect(previewFrom({ state: 'error' })).toEqual({ state: 'failed' })
    expect(previewFrom({ state: 'success', environment_url: 'https://site-abc.vercel.app' })).toEqual({
      state: 'ready',
      url: 'https://site-abc.vercel.app',
    })
  })
})
