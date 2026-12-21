declare module 'virtual:pannello/sections' {
  export const pages: import('./sections.ts').PanelPages
  export const collections: import('./collections.ts').PanelCollections
  export const route: string
  export const site: string | null
  export const languages: import('./sections.ts').PanelLanguages | null
  export const theme: import('./theme.ts').PanelTheme
  export const hasCanvas: boolean
}

declare module 'virtual:pannello/canvas' {
  export const pages: import('./sections.ts').PanelPages
  export const collections: import('./collections.ts').PanelCollections
  export const languages: import('./sections.ts').PanelLanguages | null
  export const Layout: import('./sections.ts').PanelComponent
}
