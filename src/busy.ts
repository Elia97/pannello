import { messages } from './messages.ts'
import { announce, showNotice } from './status.ts'

const LABELS: Record<string, string> = {
  save: messages.saving,
  publish: messages.publishing,
  create: messages.creating,
  remove: messages.removing,
  link: messages.sendingLink,
}

function labelOf(button: HTMLButtonElement): HTMLElement {
  return button.querySelector<HTMLElement>('[data-panel-label]') ?? button
}

function buttons(): NodeListOf<HTMLButtonElement> {
  return document.querySelectorAll<HTMLButtonElement>('[data-panel-busy] button[type="submit"], button[form]')
}

function isUploading(form: HTMLFormElement): boolean {
  return form.id === 'panel-form' && document.querySelector('[data-upload-file]:disabled') !== null
}

function onSubmit(event: SubmitEvent): void {
  const form = event.target
  if (!(form instanceof HTMLFormElement)) return
  const label = LABELS[form.dataset.panelBusy ?? '']
  if (!label) return
  if (isUploading(form)) {
    event.preventDefault()
    showNotice('upload')
    return
  }
  if (document.querySelector('[data-panel-busy][aria-busy="true"]')) {
    event.preventDefault()
    return
  }
  form.setAttribute('aria-busy', 'true')
  for (const button of buttons()) button.disabled = true
  const submitter = event.submitter ?? form.querySelector('button[type="submit"]')
  if (submitter instanceof HTMLButtonElement) {
    submitter.dataset.label = labelOf(submitter).textContent ?? ''
    labelOf(submitter).textContent = label
  }
  announce(label)
}

export function onPageShow(event: PageTransitionEvent): void {
  if (!event.persisted) return
  for (const form of document.querySelectorAll('[data-panel-busy][aria-busy="true"]')) form.removeAttribute('aria-busy')
  for (const button of buttons()) {
    button.disabled = false
    if (button.dataset.label !== undefined) labelOf(button).textContent = button.dataset.label
    delete button.dataset.label
  }
}

document.addEventListener('submit', onSubmit)
window.addEventListener('pageshow', onPageShow)
