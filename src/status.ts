export function announce(message: string): void {
  const live = document.querySelector('[data-panel-live]')
  if (live) live.textContent = message
}

export function showNotice(name: string): void {
  const status = document.querySelector('[data-panel-status]')
  const template = document.querySelector<HTMLTemplateElement>(`template[data-panel-notice="${name}"]`)
  if (!status || !template) return
  status.replaceChildren(template.content.cloneNode(true))
  status.scrollIntoView({ block: 'nearest' })
}
