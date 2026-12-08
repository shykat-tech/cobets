import { useEffect } from 'react'
import type { BallState } from '../components/Ball'

/**
 * Animated tab icon: the ball blinks every few seconds, and a status dot shows the round, in the same colours
 * as the logo's dot (amber: betting open, red: someone is inside, pulsing). Frames are swapped SVG data URLs,
 * which every browser shows, unlike SVG animation inside a favicon.
 */
const DOT: Partial<Record<BallState, string>> = { glance: '#f0a020', excited: '#e5484d' }

function frame(blink: boolean, dot: string | undefined, big: boolean) {
  const eye = (x: number, cy: number) =>
    blink
      ? `<rect x="${x}" y="${cy - 0.8}" width="3.4" height="1.6" rx=".8"/>`
      : `<rect x="${x}" y="${cy - 4.5}" width="3.4" height="9" rx="1.7" transform="rotate(12 ${x + 1.7} ${cy})"/>`
  const r = big ? 6 : 4.75
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
    `<circle cx="16" cy="16" r="14.25" fill="#f4f1ec" stroke="#1f2022" stroke-width="1.5"/>` +
    `<g fill="#1f2022">${eye(10.4, 15)}${eye(17.4, 14.5)}</g>` +
    (dot ? `<circle cx="25.5" cy="6.5" r="${r}" fill="${dot}" stroke="#1f2022" stroke-width="1.5"/>` : '') +
    `</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

export function useFavicon(mood: BallState) {
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    const el = link
    const dot = DOT[mood]
    const pulse = mood === 'excited'
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let tick = 0
    const show = () => {
      // 600 ms steps: blink on one step out of six; while someone is inside the dot pulses every other step
      const blink = !still && tick % 6 === 5
      el.type = 'image/svg+xml'
      el.href = frame(blink, dot, pulse && !still && tick % 2 === 1)
      tick++
    }
    show()
    if (still) return
    const id = window.setInterval(show, 600)
    return () => window.clearInterval(id)
  }, [mood])
}
