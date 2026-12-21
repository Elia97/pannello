import process from 'node:process'

import { type ContentStore, localStore } from './content-store.ts'
import { createGitHubStore } from './github.ts'
import { readGitHubConfig } from './github-client.ts'
import { type ClientRequest, isDirectLocalRequest } from './loopback.ts'

interface StoreOptions {
  dev: boolean
  signedIn: boolean
  env?: Record<string, string | undefined>
}

export function canEdit(client: ClientRequest, { dev, signedIn }: Pick<StoreOptions, 'dev' | 'signedIn'>): boolean {
  return signedIn || (dev && isDirectLocalRequest(client))
}

export function resolveStore(
  client: ClientRequest,
  { dev, signedIn, env = process.env }: StoreOptions,
): ContentStore | undefined {
  if (!canEdit(client, { dev, signedIn })) return undefined
  const github = readGitHubConfig(env)
  if (github) return createGitHubStore(github)
  return dev ? localStore : undefined
}
