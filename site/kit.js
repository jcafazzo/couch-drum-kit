// Layout uses a 1000 × 440 design space, stored as image fractions.
export const kit = [
  ['left', 'Left kick', '#98a2ff', 395, 365, 71, 29, 225, 351, 0],
  ['right', 'Right kick', '#40e5ff', 610, 365, 71, 29, 786, 351, 0],
  ['snare', 'Snare', '#c0ff49', 425, 258, 92, 30, 246, 291, -4],
  ['rack', 'Rack tom', '#4ef2c2', 371, 159, 75, 28, 303, 81, 9],
  ['floor', 'Floor tom', '#b5a0ff', 583, 201, 76, 29, 675, 65, -8],
  ['hat', 'Hi-hat', '#ffac48', 213, 196, 72, 24, 100, 127, -9],
  ['ride', 'Ride', '#ff62ab', 765, 260, 94, 26, 898, 311, -12],
  ['crash1', 'Crash 1', '#ff7954', 519, 99, 77, 20, 452, 39, 7],
  ['crash2', 'Crash 2', '#ffe36a', 779, 141, 78, 22, 907, 86, 9],
].map(([id, name, color, x, y, w, h, lx, ly, angle], i) => ({
  id,
  name,
  color,
  x,
  y,
  w,
  h,
  lx,
  ly,
  angle,
  kind: i < 2 ? 'foot' : 'stick',
  shape: i < 2 ? 'pad' : i < 5 ? 'drum' : 'cymbal',
}))
export const byId = Object.fromEntries(kit.map((d) => [d.id, d]))
export function defaults() {
  return kit.map(({ id, kind, x, y, w, h, angle }) => {
    const n = kind === 'foot' ? 4 : 8,
      a = (angle * Math.PI) / 180
    const points = Array.from({ length: n }, (_, i) => {
      const u = w * Math.cos((i * 2 * Math.PI) / n),
        v = h * Math.sin((i * 2 * Math.PI) / n)
      return [(x + u * Math.cos(a) - v * Math.sin(a)) / 1000, (y + v * Math.cos(a) + u * Math.sin(a)) / 440]
    })
    return { id, kind, points, voice: id }
  })
}
export const markers = [
  ['A', 'stick', '#45ff14'],
  ['B', 'stick', '#ff16dc'],
  ['L', 'foot', '#00faff'],
  ['R', 'foot', '#2444ff'],
].map(([id, kind, color]) => ({ id, kind, color }))
export const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v))
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
