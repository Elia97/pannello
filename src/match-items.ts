export interface Match<T> {
  item: T | undefined
  equal: boolean
}

export function matchItems<T, V>(
  items: readonly T[],
  next: readonly V[],
  isEqual: (item: T, value: V) => boolean,
  likeness: (item: T, value: V) => number,
): Match<T>[] {
  const left = new Set(items.keys())
  const take = (index: number | undefined) => {
    if (index !== undefined) left.delete(index)
    return index
  }
  const equal = next.map((value, position) =>
    take([position, ...left].find((index) => left.has(index) && isEqual(items[index] as T, value))),
  )
  const still = items.length === next.length && equal.every((index, position) => (index ?? position) === position)
  const closest = (value: V, position: number) => {
    const scores = new Map([...left].map((index) => [index, likeness(items[index] as T, value)]))
    if (still && (scores.get(position) ?? 0) > 0) return position
    const best = Math.max(0, ...scores.values())
    return [...left].find((index) => scores.get(index) === best)
  }
  return next.map((value, position) => {
    const index = equal[position] ?? take(closest(value, position))
    return { item: index === undefined ? undefined : items[index], equal: equal[position] !== undefined }
  })
}
