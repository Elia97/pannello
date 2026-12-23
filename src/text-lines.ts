export function textLines(value: unknown): string[] {
  const texts: unknown[] = Array.isArray(value) ? value : [value]
  return texts.flatMap((text) => (typeof text === 'string' ? text.split(/\r?\n/) : [])).filter((line) => line.trim())
}

export function textOrList(value: unknown): string | string[] | undefined {
  const lines = textLines(value)
  return lines.length > 1 ? lines : lines[0]
}

export function sameLines(first: unknown, second: unknown): boolean {
  return JSON.stringify(textLines(first)) === JSON.stringify(textLines(second))
}
