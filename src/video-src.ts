// Il massimo di un video sul piano gratuito di Cloudinary (cloudinary.com/pricing/compare-plans);
// oltre, Cloudinary chiede comunque l'invio a pezzi (cloudinary.com/documentation/upload_images).
export const VIDEO_MAX_MEGABYTES = 100

const CLOUDINARY_VIDEO = /^https:\/\/res\.cloudinary\.com\/[^/?#]+\/video\/upload\/[^?#]*[^/?#]/

export function isPanelVideoSrc(value: string): boolean {
  return CLOUDINARY_VIDEO.test(value) && URL.canParse(value)
}

// MP4 e MOV aprono con lunghezza e nome di un atomo; nel MOV `ftyp` è facoltativo (Apple, QuickTime File Format).
const ATOM = /^[\s\S]{4}(?:ftyp(?!hei|mif1|msf1|avi|M4[AB])|moov|mdat|wide|free|skip)/
const WEBM = '\x1a\x45\xdf\xa3'

export async function isVideo(file: Blob): Promise<boolean> {
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  return start.startsWith(WEBM) || ATOM.test(start)
}
