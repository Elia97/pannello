function templateOf(union: Element, type: string | undefined): HTMLTemplateElement | undefined {
  const templates = [...union.querySelectorAll<HTMLTemplateElement>(':scope > template')]
  return templates.find((template) => template.dataset.type === type)
}

export function onChange({ target }: Event): void {
  const choice = target instanceof HTMLSelectElement && target.dataset.typeChoice !== undefined ? target : null
  const union = choice?.closest('[data-union]')
  const shown = union?.querySelector<HTMLElement>(':scope > [data-type-fields]')
  if (!(choice && union && shown)) return
  templateOf(union, shown.dataset.typeFields)?.content.append(...shown.childNodes)
  shown.replaceChildren(...(templateOf(union, choice.value)?.content.childNodes ?? []))
  shown.dataset.typeFields = choice.value
}

document.addEventListener('change', onChange)
