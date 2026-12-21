export function checkedValue(name: string): string | undefined {
  return document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value
}

export function showForm(): void {
  const tab = document.querySelector<HTMLInputElement>('input[name="panel-view"][value="form"]')
  if (tab) tab.checked = true
}

export function formValues(form: HTMLFormElement): URLSearchParams {
  const values = new URLSearchParams()
  for (const [name, value] of new FormData(form)) if (typeof value === 'string') values.append(name, value)
  return values
}
