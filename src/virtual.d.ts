declare module 'virtual:pannello/sections' {
  export const pages: import('./sections.ts').PanelPages
  export const collections: import('./collections.ts').PanelCollections
  export const route: string
  export const site: string | null
  export const languages: import('./sections.ts').PanelLanguages | null
}
