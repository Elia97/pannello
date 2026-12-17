import process from 'node:process'

import { type ContentStore, localStore } from './content-store.ts'
import { createGitHubStore, readGitHubConfig } from './github.ts'
import { isDirectLocalRequest } from './loopback.ts'

interface StoreOptions {
  dev: boolean
  env?: Record<string, string | undefined>
}

export function resolveStore(headers: Headers, { dev, env = process.env }: StoreOptions): ContentStore | undefined {
  const github = readGitHubConfig(env)
  if (github) return createGitHubStore(github)
  if (dev && isDirectLocalRequest(headers)) return localStore
  return undefined
}
