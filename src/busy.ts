import { messages } from './messages.ts'
import { announce } from './status.ts'

const LABELS: Record<string, string> = {
  save: messages.saving,
  publish: messages.publishing,
  create: messages.creating,
  remove: messages.removing,
}

function labelOf(button: HTMLButtonElement): HTMLElement {
  return button.querySelector<HTMLElement>('[data-panel-label]') ?? button
}

function buttons(): NodeListOf<HTMLButtonElement> {
  return document.querySelectorAll<HTMLButtonElement>('[data-panel-busy] button[type="submit"]')
}

function onSubmit(event: SubmitEvent): void {
  const form = event.target
  if (!(form instanceof HTMLFormElement)) return
  const label = LABELS[form.dataset.panelBusy ?? '']
  if (!label) return
  if (form.querySelector('[data-image-file]:disabled')) {
    event.preventDefault()
    announce(messages.waitUpload, true)
    return
  }
  if (document.querySelector('[data-panel-busy][aria-busy="true"]')) {
    event.preventDefault()
    return
  }
  form.setAttribute('aria-busy', 'true')
  for (const button of buttons()) button.disabled = true
  const submitter = form.querySelector<HTMLButtonElement>('button[type="submit"]')
  if (submitter) {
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
