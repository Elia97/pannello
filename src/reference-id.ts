export function referenceId(value: unknown): string | undefined {
  if (typeof value === 'object' && value !== null && 'id' in value) return referenceId(value.id)
  if (typeof value === 'number') return String(value)
  return typeof value === 'string' && value !== '' ? value : undefined
}
