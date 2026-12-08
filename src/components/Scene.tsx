import type { CSSProperties } from 'react'

/* Small scene pieces that sit around the ball, plus the drawn head used as an avatar
   for people who haven't signed in yet (signed-in people show their Google photo). */

export function Coin({ size = 36, style }: { size?: number; style?: CSSProperties }) {
  return <span aria-hidden className="coin" style={{ width: size, height: size, fontSize: size / 2, ...style }}>৳</span>
}

/** Falling confetti over a box; seeded so it renders the same every time. */
export function Confetti({ n = 16, height = 400 }: { n?: number; height?: number }) {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return (
    <span aria-hidden className="confetti">
      {Array.from({ length: n }, (_, k) => {
        const [w, h] = [[8, 14], [10, 6], [6, 12], [9, 9]][k % 4]
        return (
          <i key={k} style={{
            left: `${4 + rnd() * 92}%`, width: w, height: h, borderRadius: k % 4 === 0 ? '50%' : 2,
            background: k % 3 ? 'currentColor' : '#5b5651', ['--fy' as string]: `${height}px`,
            animation: `fall ${(2.2 + rnd() * 1.2).toFixed(2)}s linear ${(rnd() * 3).toFixed(2)}s infinite`,
          }} />
        )
      })}
    </span>
  )
}

/** Avatar for someone with no profile photo yet (they haven't signed in): a small black ball
 *  with the mascot's pill eyes. The eye pose comes from their id, so each person keeps theirs. */
const AV_EYES: [number, number, number, number, number][][] = [
  [[19, 20, 4, 10, -18], [29, 18, 4, 10, -18]], // looking up-right
  [[17, 24, 4.5, 11, 12], [29, 25, 4.5, 11, 12]], // straight ahead
  [[16, 22, 6, 7, 0], [28, 21, 6, 7, 0]], // round, surprised
  [[18, 23, 4, 10, 4], [29, 23, 9, 3.5, 6]], // winking
]
export function MiniBall({ seed, size, unknown }: { seed: string; size: number; unknown?: boolean }) {
  if (unknown)
    return (
      <svg className="miniball" width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ display: 'block', flex: 'none' }}>
        <circle className="miniball-body" cx={24} cy={24} r={23.25} />
        <text x={24} y={25} textAnchor="middle" dominantBaseline="central" fill="#fff" fontFamily="Poppins, sans-serif" fontWeight={800} fontSize={24}>?</text>
      </svg>
    )
  const h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
  const eyes = AV_EYES[(h >>> 3) % AV_EYES.length]
  return (
    <svg className="miniball" width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ display: 'block', flex: 'none' }}>
      <circle className="miniball-body" cx={24} cy={24} r={23.25} />
      {eyes.map(([x, y, w, ht, a], k) => (
        <rect key={k} x={-w / 2} y={-ht / 2} width={w} height={ht} rx={Math.min(w, ht) / 2} fill="#fff" transform={`translate(${x} ${y}) rotate(${a})`} />
      ))}
    </svg>
  )
}
