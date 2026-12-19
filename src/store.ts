import process from 'node:process'

import { type ContentStore, localStore } from './content-store.ts'
import { createGitHubStore } from './github.ts'
import { readGitHubConfig } from './github-client.ts'
import { isDirectLocalRequest } from './loopback.ts'

interface StoreOptions {
  dev: boolean
  signedIn: boolean
  env?: Record<string, string | undefined>
}

export function canEdit(headers: Headers, { dev, signedIn }: Pick<StoreOptions, 'dev' | 'signedIn'>): boolean {
  return signedIn || (dev && isDirectLocalRequest(headers))
}

export function resolveStore(
  headers: Headers,
  { dev, signedIn, env = process.env }: StoreOptions,
): ContentStore | undefined {
  if (!canEdit(headers, { dev, signedIn })) return undefined
  const github = readGitHubConfig(env)
  if (github) return createGitHubStore(github)
  return dev ? localStore : undefined
}
