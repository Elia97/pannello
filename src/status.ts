export function announce(message: string, error = false): void {
  const status = document.querySelector('[data-panel-status]')
  if (!status) return
  status.textContent = message
  status.classList.toggle('panel-status--error', error)
}
