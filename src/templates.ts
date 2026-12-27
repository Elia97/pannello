export function templateOf(root: Element, type: string | undefined): HTMLTemplateElement | undefined {
  const templates = [...root.querySelectorAll<HTMLTemplateElement>(':scope > template')]
  return templates.find((template) => template.dataset.type === type)
}
