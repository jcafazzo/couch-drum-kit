import test from 'node:test'
import assert from 'node:assert/strict'
import { createFusion } from '../site/fusion.mjs'

// Approximate centers and silhouettes from the reference, no image input.
const layout = [
  ['hat', 0.35, 0.23],
  ['crash1', 0.435, 0.084],
  ['rack', 0.467, 0.22],
  ['floor', 0.58, 0.31],
  ['crash2', 0.686, 0.235],
  ['snare', 0.414, 0.42],
  ['ride', 0.624, 0.52],
  ['left', 0.296, 0.69, 'foot'],
  ['right', 0.355, 0.85, 'foot'],
]
const zones = layout.map(([id, x, y, kind = 'stick']) => {
  const n = kind === 'foot' ? 4 : 12
  const points = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n
    return [x + 0.045 * Math.cos(a), y + 0.036 * Math.sin(a)]
  })
  return { id, kind, points }
})

function kit(options) {
  const f = createFusion(options)
  f.setZones(zones)
  return f
}
const tip = (x, y, id = 'A', kind = 'stick', confidence = 0.96) => ({ id, kind, x, y, confidence })
const hit = (f, t = 100, energy = 0.7) => f.onOnset({ t, energy })
function stroke(f, x, y, distance = 0.12, t = 100, id = 'A', kind = 'stick', confidence = 0.96) {
  for (let i = 3; i >= 0; i--) {
    f.pushFrame({ t: t - i * 20, tips: [tip(x, y - (distance * i) / 3, id, kind, confidence)] })
  }
}

test('all nine zones, with onset clock, calibrated coordinates and numeric IDs', () => {
  const f = kit()
  for (const [id, x, y, kind = 'stick'] of layout) {
    f.reset()
    stroke(f, x, y, kind === 'foot' ? 0.023 : 0.068, 100, 0, kind)
    const result = hit(f)
    assert.deepEqual(result, { zoneId: id, tipId: 0, x, y, velocity: result?.velocity, t: 100 })
    assert.ok(Number.isInteger(result.velocity) && result.velocity >= 1 && result.velocity <= 127)
  }
})

test('velocity increases independently with energy and speed', () => {
  function velocity(distance, energy) {
    const f = kit()
    stroke(f, 0.414, 0.42, distance)
    return hit(f, 100, energy).velocity
  }
  assert.ok(velocity(0.05, 0.2) < velocity(0.05, 0.8))
  assert.ok(velocity(0.05, 0.8) < velocity(0.18, 0.8))
  assert.equal(velocity(0.3, 1), 127)
})

for (const kind of ['foot', 'stick']) {
  const pair = kind === 'foot' ? layout.slice(7) : layout.slice(5, 7)
  const travel = kind === 'foot' ? 0.04 : 0.12
  for (const [fps, beat, delay] of [
    [100, 40, 0],
    [60, 60, 15],
    [30, 100, 15],
  ]) {
    test(`alternating ${kind} at ${fps} fps, delay ${delay} ms`, () => {
      for (const offset of [0, 3, 7, 9]) {
        const f = kit()
        let t = offset
        for (let n = 2; n < 18; n++) {
          while (t <= n * beat - delay) {
            const tips = pair.map(([, x, y], i) => {
              const phase = (t + beat * i) % (2 * beat)
              const lift = Math.min(phase, 2 * beat - phase) / beat
              return tip(x, y - travel * lift, i, kind)
            })
            f.pushFrame({ t, tips })
            t += 1000 / fps
          }
          assert.equal(hit(f, n * beat)?.zoneId, pair[n % 2][0], [kind, fps, offset, n].join('/'))
        }
      }
    })
  }
}

test('a new attack beats a resting tip, a slower mover and a fast off-pad tip', () => {
  const f = kit()
  for (let i = 0; i < 4; i++) {
    f.pushFrame({
      t: 40 + 20 * i,
      tips: [
        tip(0.35, 0.23, 'still'),
        tip(0.58, 0.28 + 0.01 * i, 'slow'),
        tip(0.92, 0.11 + 0.09 * i, 'miss'),
        tip(0.414, 0.24 + 0.06 * i, 'fast'),
      ],
    })
  }
  assert.equal(hit(f)?.tipId, 'fast')
})

test('project a diagonal approach over 35 ms of camera delay, ignore future frames', () => {
  const f = kit()
  for (const t of [20, 65, 50, 35, 105]) {
    const s = (100 - t) / 1000
    f.pushFrame({ t, tips: [t > 100 ? tip(0.58, 0.31) : tip(0.414 - s, 0.42 - 2.2 * s)] })
  }
  const result = hit(f)
  assert.equal(result?.zoneId, 'snare')
  assert.ok(Math.hypot(result.x - 0.414, result.y - 0.42) < 0.001)
  assert.equal(result.t, 100)
})

test('a short rebound can confirm a landing once, then another lift rearms it', () => {
  const f = kit()
  stroke(f, 0.414, 0.42, 0.14, 84)
  f.pushFrame({ t: 100, tips: [tip(0.414, 0.37)] })
  assert.equal(hit(f)?.y, 0.42)
  assert.equal(hit(f), null)
  f.pushFrame({ t: 120, tips: [tip(0.414, 0.29)] })
  assert.equal(hit(f, 140), null)
  f.pushFrame({ t: 145, tips: [tip(0.414, 0.35)] })
  f.pushFrame({ t: 170, tips: [tip(0.414, 0.42)] })
  assert.equal(hit(f, 170)?.zoneId, 'snare')
})

test('ignore echoes, low confidence, wrong limbs, invalid transients and stale data', () => {
  const reasons = []
  const f = kit({ onReject: (reason) => reasons.push(reason) })
  stroke(f, 0.414, 0.42, 0.1, 100, 'A', 'foot')
  stroke(f, 0.355, 0.85, 0.1, 100, 'A', 'stick')
  stroke(f, 0.414, 0.42, 0.1, 100, 'B', 'stick', 0.19)
  assert.equal(hit(f), null)
  f.reset()
  stroke(f, 0.414, 0.42)
  // The worklet gates low energy. Fusion rejects invalid energy.
  assert.equal(hit(f, 100, -1), null)
  assert.equal(hit(f, 105)?.zoneId, 'snare')
  assert.equal(hit(f, 145), null)
  f.pushFrame({ t: 165, tips: [] })
  assert.equal(hit(f, 165), null)
  assert.equal(reasons.at(-1), 'no fresh unused track')
  f.reset()
  assert.equal(hit(f), null)
})

test('no motion, mild jitter, upward travel, horizontal sweep and isolated points are silent', () => {
  const f = kit()
  for (let i = 0; i < 6; i++) {
    f.pushFrame({
      t: 20 * i,
      tips: [
        tip(0.35, 0.23, 'rest'),
        tip(0.58, 0.31 + 0.004 * (-1) ** i, 'noise'),
        tip(0.414, 0.52 - 0.02 * i, 'up'),
        tip(0.3 + 0.02 * i, 0.42, 'side'),
        tip(0.355, 0.85 + 0.003 * (-1) ** i, 'foot', 'foot'),
        tip(0.414, 0.42, i),
      ],
    })
  }
  assert.equal(hit(f, 100, 1), null)
})

test('concave polygon, edge, outside notch, reversed winding and repeated closing vertex', () => {
  const f = kit()
  const points = [
    [0.3, 0.3],
    [0.6, 0.3],
    [0.6, 0.4],
    [0.4, 0.4],
    [0.4, 0.6],
    [0.3, 0.6],
    [0.3, 0.3],
  ]
  for (const shape of [points, [...points].reverse()]) {
    f.setZones([{ id: 'L', kind: 'stick', points: shape }])
    for (const [x, y, expected] of [
      [0.35, 0.55, 'L'],
      [0.4, 0.5, 'L'],
      [0.55, 0.55, undefined],
    ]) {
      f.reset()
      stroke(f, x, y)
      assert.equal(hit(f)?.zoneId, expected)
    }
  }
})

test('a previous beat cannot be reused by a second tip when the camera stalls', () => {
  const f = kit()
  stroke(f, 0.414, 0.42, 0.15, 100, 'A')
  stroke(f, 0.624, 0.52, 0.09, 100, 'B')
  assert.equal(hit(f)?.tipId, 'A')
  assert.equal(hit(f, 140), null)
})

test('a held tip, long tracking gaps and a noisy pedal do not look like attacks', () => {
  const f = kit()
  for (const t of [0, 20, 40, 60, 80, 100]) {
    f.pushFrame({
      t,
      tips: [
        tip(0.414, t ? 0.42 : 0.32, 'held'),
        tip(0.355, 0.85 + [-0.007, 0.006, -0.006, 0.005, -0.007, 0.006][t / 20], 'foot', 'foot'),
        ...([0, 100].includes(t) ? [tip(0.58, t ? 0.31 : 0.2, 'gap')] : []),
      ],
    })
  }
  assert.equal(hit(f), null)
})

test('same ID across limb types, duplicate capture, missing frame and out-of-order delivery', () => {
  const f = kit()
  for (const t of [40, 100, 60]) {
    f.pushFrame({ t, tips: [tip(0.355, 0.85 - (100 - t) * 0.0006, 0, 'foot'), tip(0.35, 0.23, 0)] })
  }
  f.pushFrame({ t: 100, tips: [tip(0.91, 0.4, 0, 'foot', 0.55)] })
  assert.equal(hit(f)?.zoneId, 'right')
})

test('a delayed first prediction cannot invent a lift for the next onset', () => {
  const f = kit()
  stroke(f, 0.414, 0.36, 0.18, 80)
  assert.equal(hit(f)?.zoneId, 'snare')
  f.pushFrame({ t: 105, tips: [tip(0.414, 0.4)] })
  f.pushFrame({ t: 145, tips: [tip(0.414, 0.45)] })
  assert.equal(hit(f, 145), null)
})

test('seeded idle jitter up to 0.5% of the frame stays silent', () => {
  const f = kit()
  let seed = 959
  const noise = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return (seed / 2 ** 31 - 1) * 0.005
  }
  for (const fps of [30, 60, 120]) {
    for (let n = 0; n < 100; n++) {
      f.reset()
      for (let j = 0; j <= fps / 10; j++) {
        f.pushFrame({
          t: (j * 1000) / fps,
          tips: [tip(0.414 + noise(), 0.42 + noise()), tip(0.355 + noise(), 0.85 + noise(), 'B', 'foot')],
        })
      }
      assert.equal(hit(f), null)
    }
  }
})
