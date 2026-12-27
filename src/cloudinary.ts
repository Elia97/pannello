import { createHash } from 'node:crypto'
import process from 'node:process'

export type UploadKind = 'image' | 'pdf' | 'video'

const PARAMS: Record<UploadKind, Record<string, string>> = {
  image: { allowed_formats: 'jpg,jpeg,png,webp,avif,gif' },
  pdf: { allowed_formats: 'pdf', use_filename: 'true' },
  video: { allowed_formats: 'mp4,mov,webm' },
}

export function uploadKind(value: unknown): UploadKind {
  return value === 'pdf' || value === 'video' ? value : 'image'
}

export interface CloudinaryConfig {
  cloudName: string
  apiKey: string
  apiSecret: string
}

export interface SignedUpload {
  url: string
  fields: Record<string, string>
}

export function readCloudinaryConfig(
  env: Record<string, string | undefined> = process.env,
): CloudinaryConfig | undefined {
  const raw = env.CLOUDINARY_URL
  if (!raw || !URL.canParse(raw)) return undefined
  const url = new URL(raw)
  const config = {
    cloudName: url.hostname,
    apiKey: decodeURIComponent(url.username),
    apiSecret: decodeURIComponent(url.password),
  }
  if (url.protocol !== 'cloudinary:' || !(config.cloudName && config.apiKey && config.apiSecret)) return undefined
  return config
}

// Cloudinary firma i parametri in ordine alfabetico, uniti da `&`, con il segreto in coda e
// SHA-1, esclusi file, cloud_name, resource_type e api_key (cloudinary.com/documentation/authentication_signatures).
function signature(params: Record<string, string>, secret: string): string {
  const signed = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
  return createHash('sha1').update(`${signed}${secret}`).digest('hex')
}

export function signUpload(config: CloudinaryConfig, kind: UploadKind = 'image', now = Date.now()): SignedUpload {
  const params = { ...PARAMS[kind], timestamp: String(Math.floor(now / 1000)) }
  const resource = kind === 'video' ? 'video' : 'image'
  return {
    url: `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resource}/upload`,
    fields: { ...params, api_key: config.apiKey, signature: signature(params, config.apiSecret) },
  }
}
