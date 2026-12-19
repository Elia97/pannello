import process from 'node:process'

import { type ContentStore, localStore } from './content-store.ts'
import { createGitHubStore, readGitHubConfig } from './github.ts'
import { isDirectLocalRequest } from './loopback.ts'

interface StoreOptions {
  dev: boolean
  signedIn: boolean
  env?: Record<string, string | undefined>
}

export function resolveStore(
  headers: Headers,
  { dev, signedIn, env = process.env }: StoreOptions,
): ContentStore | undefined {
  if (!(signedIn || (dev && isDirectLocalRequest(headers)))) return undefined
  const github = readGitHubConfig(env)
  if (github) return createGitHubStore(github)
  return dev ? localStore : undefined
}
