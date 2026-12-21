export function openAround(element: Element): void {
  let details = element.closest('details')
  while (details) {
    details.open = true
    details = details.parentElement?.closest('details') ?? null
  }
}
