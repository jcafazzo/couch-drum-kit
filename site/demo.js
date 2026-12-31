import { byId, markers, random, clamp } from './kit.js'

// A short percussion study. These events drive only the two input channels.
const rng = random(914)
const parts = [
  'crash1 left right hat snare left hat right ride left right hat snare left rack floor',
  'crash2 right left ride snare right ride left hat right left hat snare rack floor ride',
  'crash1 left right left right snare hat right left ride snare left right rack floor snare',
  'crash2 right left ride snare hat left right left hat snare ride rack floor snare crash1',
]
let hand = 0
export const truth = parts
  .flatMap((part) => part.split(' '))
  .map((zoneId, i) => {
    const d = byId[zoneId],
      marker = d.kind === 'foot' ? (zoneId === 'left' ? 2 : 3) : hand++ % 2
    return {
      zoneId,
      marker,
      t: 610 + Math.round(i * 143 + 5 * rng()) + (i % 16 === 2 ? -57 : 0),
      x: d.x + (rng() - 0.5) * 32,
      y: d.y + (rng() - 0.5) * 7,
      level: 0.095 + 0.89 * rng(),
    }
  })
export const noise = [250, truth.at(-1).t + 380]
export const duration = noise[1] + 900
const strokes = markers.map((_, i) => truth.filter((h) => h.marker === i))

// Animated high arc, downstroke, short hold and rebound. Sample off phase
// with respect to the audio, including small position and timing errors.
export function motion(t) {
  return markers.map(({ color }, i) => {
    const list = strokes[i],
      next = list.find((h) => h.t > t),
      last = list.findLast((h) => h.t <= t)
    const foot = i > 1
    const home = { x: [385, 644, 395, 610][i], y: [170, 151, 365, 365][i] }
    const a = last || { ...home, t: 120 },
      b = next || { ...home, t: a.t + 720 }
    const lift = foot ? 25 : 71,
      fall = foot ? 77 : 88
    const y0 = last ? Math.max(22, a.y - lift) : home.y,
      y1 = next ? Math.max(22, b.y - lift) : y0
    const p = clamp((t - a.t - 40) / Math.max(16, b.t - a.t - fall - 42))
    const mix = p * p * (3 - 2 * p)
    let x = a.x + (b.x - a.x) * mix,
      y = y0 + (y1 - y0) * mix
    if (last && t - a.t < 65) y = a.y - (a.y - y0) * clamp((t - a.t - 7) / 58)
    if (next && b.t - t < fall) y = y1 + (b.y - y1) * (1 - (b.t - t) / fall)
    return { x: x + 2 * Math.sin(0.06 * t + i), y: y + 1.2 * Math.sin(0.117 * t + 2 * i), color }
  })
}

export function impulses(ctx) {
  const buffer = ctx.createBuffer(1, Math.ceil((duration * ctx.sampleRate) / 1000), ctx.sampleRate)
  const data = buffer.getChannelData(0),
    rand = random(214)
  for (let i = 0; i < data.length; i++) data[i] = (rand() - 0.5) * 0.004
  for (const { t, level } of [...truth, ...noise.map((t) => ({ t, level: 0.48 }))]) {
    const start = Math.round((t * ctx.sampleRate) / 1000)
    for (let i = 0; i < ctx.sampleRate * 0.05; i++) {
      const s = i / ctx.sampleRate
      data[start + i] += level * Math.exp(-s * 135) * (0.65 * (2 * rand() - 1) + 0.35 * Math.cos(1100 * s))
    }
  }
  return buffer
}
