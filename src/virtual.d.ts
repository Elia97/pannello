declare module 'virtual:pannello/sections' {
  export const sections: import('./sections.ts').PanelSections
  export const route: string
  export const site: string | null
}
