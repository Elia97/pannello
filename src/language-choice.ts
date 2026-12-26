import type { PanelCollection, PanelCollections } from './collections.ts'
import type { PanelLanguages, PanelPages, PanelSection } from './sections.ts'
import type { PanelView } from './view.ts'

function viewDefinition(view: PanelView): PanelSection | PanelCollection | undefined {
  if (view.kind === 'home') return undefined
  if (view.kind === 'section') return view.target.entry
  return view.kind === 'entry' || view.kind === 'remove' ? view.target.definition : view.definition
}

export function hasLanguageChoice(
  view: PanelView,
  pages: PanelPages,
  collections: PanelCollections,
  languages: PanelLanguages | null,
): boolean {
  if (!languages || languages.all.length < 2) return false
  const shown = viewDefinition(view)
  if (shown) return !shown.singleFile
  const sections = Object.values(pages).flatMap((page) => Object.values(page.sections))
  return [...sections, ...Object.values(collections)].some(({ singleFile }) => !singleFile)
}
