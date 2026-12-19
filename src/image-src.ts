const CLOUDINARY_DELIVERY = 'https://res.cloudinary.com/'

export function isPanelImageSrc(value: string): boolean {
  if (value.startsWith('/')) return !value.startsWith('//')
  return value.startsWith(CLOUDINARY_DELIVERY) && URL.canParse(value)
}
