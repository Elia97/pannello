import type { z } from 'astro/zod'

export interface PanelSection {
  title: string
  file: string
  schema: z.ZodObject
}

export type PanelSections = Record<string, PanelSection>

export function definePanelSections<T extends PanelSections>(sections: T): T {
  return sections
}

export function findSection(sections: PanelSections, id: unknown): PanelSection | undefined {
  return typeof id === 'string' && Object.hasOwn(sections, id) ? sections[id] : undefined
}
