interface Size {
  width: number
  height: number
}

export type Device = 'computer' | 'tablet' | 'phone'

export const DEVICES: Readonly<Record<Device, Size>> = {
  computer: { width: 1280, height: 800 },
  tablet: { width: 768, height: 1024 },
  phone: { width: 390, height: 844 },
}

export function deviceOf(value: string | undefined): Device {
  return value === 'tablet' || value === 'phone' ? value : 'computer'
}

export function fitFrame(frame: HTMLIFrameElement, root: Element | undefined, device: Size, room: Size): number {
  const scale = Math.min(1, room.width / device.width)
  const view = frame.contentWindow
  const scroll = { left: view?.scrollX ?? 0, top: view?.scrollY ?? 0 }
  frame.style.width = `${device.width}px`
  frame.style.transform = `scale(${scale})`
  // In un iframe `svh` segue l'altezza dell'iframe: il contenuto si misura con quella del dispositivo.
  frame.style.height = `${device.height}px`
  const content = Math.ceil(root?.getBoundingClientRect().height ?? 0) || device.height
  const height = Math.min(content, room.height / scale)
  frame.style.height = `${height}px`
  view?.scrollTo(scroll)
  const box = frame.parentElement
  if (box) Object.assign(box.style, { width: `${device.width * scale}px`, height: `${height * scale}px` })
  return scale
}
