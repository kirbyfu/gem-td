// Small helpers for the page.

export const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

/** An element with a class and markup. Only for text of our own. */
export function make(tag: string, className = '', html = ''): HTMLElement {
  const element = document.createElement(tag)
  element.className = className
  element.innerHTML = html
  return element
}

export function button(html: string, act: () => void, className = ''): HTMLButtonElement {
  const element = make('button', className, html) as HTMLButtonElement
  element.onclick = act
  return element
}

export const number = (n: number): string => Math.round(n).toLocaleString('en')
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')
export const dot = (color: string): string => `<i class="dot" style="--tint:${color}"></i>`

/** Plays an element's animation from the start. */
export function retrigger(element: HTMLElement, name: string): void {
  element.classList.remove(name)
  void element.offsetWidth
  element.classList.add(name)
}

let toastTimer = 0
/** A short message at the top of the board, as markup of our own. */
export function toast(text: string, bad = false): void {
  const element = $('toast')
  element.innerHTML = text
  element.className = bad ? 'show bad' : 'show'
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (element.className = bad ? 'bad' : ''), 2200)
}

/** Text that isn't our own, made safe to go into markup. */
export const plain = (text: string): string => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)

/** What the page remembers between visits. A browser that forbids storage just forgets. Answers whether it was kept. */
export function remember(key: string, value: unknown): boolean {
  try { localStorage.setItem(`gemtd.${key}`, JSON.stringify(value)) } catch { return false }
  return true
}
/** Takes something out of what is remembered. */
export function forget(key: string): void {
  try { localStorage.removeItem(`gemtd.${key}`) } catch { /* Then there was nothing. */ }
}
export function recall<T>(key: string, otherwise: T): T {
  try { return (JSON.parse(localStorage.getItem(`gemtd.${key}`) ?? 'null') as T | null) ?? otherwise } catch { return otherwise }
}
