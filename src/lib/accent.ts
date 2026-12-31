// Accent tokens.
//
// The owner picks one brand colour. The app uses it for every accent surface:
// the primary button, the quick-add button, nav actions, the active tab, the
// progress fill. One raw colour cannot serve all of those on both a white and a
// black background. KNT's accent is near-black, so on the dark theme a raw
// #111111 button is invisible against the page and #111111 "Add" text is
// invisible in the nav.
//
// So every accent use gets a token derived from the brand against the surface it
// sits on, rather than the brand colour being used raw:
//
//   fill    background for filled controls, at least 3:1 against the page
//   onFill  text or icon on that fill, at least 4.5:1 against it
//   ink     accent used as text or an icon, at least 4.5:1 on page and cards
//
// Colours that already pass are left alone, so the light theme keeps the exact
// accent the owner chose. Only the cases that would be unreadable move, and they
// move as little as possible.

type RGB = [number, number, number]

const WHITE: RGB = [255, 255, 255]
const INK: RGB = [11, 11, 12]
const DARK_BG: RGB = [0, 0, 0] // --bg in the dark theme
const DARK_SURFACE: RGB = [28, 28, 30] // --bg-grouped in the dark theme
const LIGHT_BG: RGB = [242, 242, 247]
const LIGHT_SURFACE: RGB = [255, 255, 255]

const FALLBACK = '#111111'

export type Theme = 'light' | 'dark'

export type AccentTokens = {
  brand: string
  fill: string
  onFill: string
  ink: string
}

function parseHex(input: string): RGB | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((input || '').trim())
  if (!match) return null
  let hex = match[1]
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('')
  }
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]
}

function toHex([r, g, b]: RGB): string {
  const part = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

function channel(value: number): number {
  const s = value / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

function luminance([r, g, b]: RGB): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: RGB, b: RGB): number {
  const la = luminance(a)
  const lb = luminance(b)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

function mix(from: RGB, to: RGB, t: number): RGB {
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]
}

// Move `colour` toward white (on a dark surface) or black (on a light one) until
// it reaches `target` contrast against `against`, and no further.
function adjust(colour: RGB, against: RGB, target: number): RGB {
  if (contrast(colour, against) >= target) return colour
  const toward: RGB = luminance(against) > 0.4 ? [0, 0, 0] : WHITE
  let last = toward
  for (let step = 1; step <= 100; step++) {
    const candidate = mix(colour, toward, step / 100)
    if (contrast(candidate, against) >= target) return candidate
    last = candidate
  }
  return last
}

// Whichever of white or near-black reads better on the fill. One of them always
// clears 4.5:1, so the label on a filled control is never the weak link.
function onColour(fill: RGB): RGB {
  return contrast(WHITE, fill) >= contrast(INK, fill) ? WHITE : INK
}

export function accentTokens(brand: string, theme: Theme): AccentTokens {
  const base = parseHex(brand) ?? (parseHex(FALLBACK) as RGB)
  const dark = theme === 'dark'
  const bg = dark ? DARK_BG : LIGHT_BG
  const surface = dark ? DARK_SURFACE : LIGHT_SURFACE

  // Text and icons: readable on the page and on cards.
  const ink = adjust(adjust(base, bg, 4.5), surface, 4.5)

  // Filled controls: the fill has to read as a surface of its own against the
  // page, or the button is a shape nobody can find.
  const fill = contrast(base, bg) >= 3 ? base : adjust(base, bg, dark ? 7 : 3)

  return {
    brand: toHex(base),
    fill: toHex(fill),
    onFill: toHex(onColour(fill)),
    ink: toHex(ink),
  }
}

let brand: string | null = null

export function currentBrand(): string {
  if (brand) return brand
  const stored = document.documentElement.style.getPropertyValue('--brand-accent').trim()
  return stored || FALLBACK
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

// Write the tokens for the current theme. Pass a brand colour to change it (the
// settings screen previews live); pass nothing to recompute after a theme switch.
export function applyAccentTokens(nextBrand?: string) {
  if (nextBrand) brand = nextBrand
  const tokens = accentTokens(currentBrand(), currentTheme())
  const style = document.documentElement.style
  style.setProperty('--brand-accent', tokens.brand)
  style.setProperty('--accent', tokens.fill)
  style.setProperty('--accent-fg', tokens.onFill)
  style.setProperty('--accent-ink', tokens.ink)
}
