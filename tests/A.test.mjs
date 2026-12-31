import test from 'node:test'
import assert from 'node:assert/strict'
import { createFusion } from '../site/fusion.mjs'

function pad(id, x, y, kind = 'stick', r = 0.04) {
  return {
    id,
    kind,
    points: [
      [x - r, y],
      [x, y - r],
      [x + r, y],
      [x, y + r],
    ],
  }
}
const snare = pad('snare', 0.4, 0.5)
const kick = pad('kick', 0.4, 0.8, 'foot')
const tip = (y, x = 0.4, id = 'L', kind = 'stick', confidence = 1) => ({ id, kind, x, y, confidence })

function kit(zones = [snare, kick], options) {
  const f = createFusion(options)
  f.setZones(zones)
  return {
    ...f,
    frame: (t, ...tips) => f.pushFrame({ t, tips }),
    hit: (t, energy = 0.7) => f.onOnset({ t, energy }),
  }
}

test('all nine targets, including short pedal presses, with idle tips in other pads', () => {
  const layout = [
    ['crash1', 0.435, 0.08],
    ['hat', 0.35, 0.23],
    ['rack', 0.47, 0.22],
    ['floor', 0.58, 0.31],
    ['crash2', 0.69, 0.23],
    ['snare', 0.415, 0.42],
    ['ride', 0.625, 0.515],
    ['left', 0.295, 0.69, 'foot'],
    ['right', 0.355, 0.85, 'foot'],
  ]
  const f = kit(layout.map((row) => pad(...row)))
  for (const [i, [id, x, y, kind = 'stick']] of layout.entries()) {
    const t = 100 + i * 120
    const travel = kind === 'foot' ? 0.026 : 0.075
    for (const dt of [60, 41, 15, 0]) {
      f.frame(
        t - dt,
        tip(y - (dt / 60) * travel, x, 0, kind),
        tip(0.42, 0.415, 1),
        tip(0.85, 0.355, 2, 'foot'),
      )
    }
    const hit = f.hit(t)
    assert.deepEqual(hit, { zoneId: id, tipId: 0, x, y, t, velocity: hit?.velocity })
    assert.ok(Number.isInteger(hit.velocity) && hit.velocity >= 1 && hit.velocity <= 127)
  }
})

test('fast alternating kicks every 40 ms, including a shared numeric id with a stick', () => {
  const f = kit([kick, pad('other', 0.6, 0.8, 'foot')])
  for (let t = 0; t <= 480; t += 10) {
    const offset = Math.abs((t % 80) - 40)
    f.frame(
      t,
      tip(0.8 - offset / 1000, 0.4, 0, 'foot'),
      tip(0.76 + offset / 1000, 0.6, 1, 'foot'),
      tip(0.8, 0.4, 0),
    )
    if (t && !(t % 40)) assert.equal(f.hit(t)?.zoneId, t % 80 ? 'kick' : 'other')
  }
})

test('lagged diagonal approach across a dropped frame, future points cannot leak in', () => {
  const f = kit()
  f.frame(20, tip(0.34, 0.32))
  f.frame(60, tip(0.42, 0.36))
  f.frame(40, tip(0.38, 0.34))
  f.frame(60, tip(0.4, 0.8, 'L', 'stick', 0.45))
  f.frame(80)
  f.frame(110, tip(0.45, 0.66))
  const hit = f.hit(100)
  assert.equal(hit?.zoneId, 'snare')
  assert.ok(Math.hypot(hit.x - 0.4, hit.y - 0.5) < 1e-6)
  assert.equal(hit.t, 100)
})

test('short rebound preserves the contact location, one stroke cannot hit twice', () => {
  const f = kit()
  f.frame(0, tip(0.33))
  f.frame(20, tip(0.42))
  f.frame(40, tip(0.5))
  f.frame(55, tip(0.43))
  assert.equal(f.hit(56)?.y, 0.5)
  assert.equal(f.hit(56), null)
  f.frame(70, tip(0.39))
  assert.equal(f.hit(92), null)
  f.frame(100, tip(0.5))
  assert.equal(f.hit(101)?.zoneId, 'snare')
})

test('a single bad frame during a stationary hold is neither a lift nor a strike', () => {
  for (const held of [0.4, 0.5]) {
    const f = kit()
    for (let i = 0; i < 6; i++) f.frame(i * 16, tip(i === 4 ? 0.9 - held : held))
    assert.equal(f.hit(80), null)
  }
})

test('sliding farther down the same pad cannot retrigger without lifting', () => {
  const f = kit()
  f.frame(0, tip(0.35))
  f.frame(20, tip(0.47))
  assert.ok(f.hit(20))
  f.frame(35, tip(0.485))
  f.frame(60, tip(0.52))
  assert.equal(f.hit(60), null)
})

test('a fill can reach a lower pad before the next visible lift', () => {
  const f = kit([snare, pad('rack', 0.47, 0.22)])
  f.frame(0, tip(0.1, 0.47))
  f.frame(20, tip(0.22, 0.47))
  assert.equal(f.hit(20)?.zoneId, 'rack')
  f.frame(50, tip(0.31, 0.43))
  f.frame(80, tip(0.5))
  assert.equal(f.hit(80)?.zoneId, 'snare')
})

test('faster confident descent wins even if another tip is more central', () => {
  const f = kit([snare, pad('tom', 0.7, 0.5)])
  f.frame(0, tip(0.45), tip(0.31, 0.7, 'R'))
  f.frame(40, tip(0.5), tip(0.5, 0.72, 'R'))
  assert.equal(f.hit(40)?.tipId, 'R')
})

test('reject noise, jitter, rising, stale, resting, weak or incompatible tracks', () => {
  const reasons = []
  const f = kit(undefined, { onReject: (reason) => reasons.push(reason) })
  for (const samples of [
    [],
    [[80, tip(0.5)]],
    [
      [10, tip(0.35)],
      [32, tip(0.5)],
    ],
    [
      [60, tip(0.55)],
      [100, tip(0.5)],
    ],
    [
      [60, tip(0.49)],
      [100, tip(0.5)],
    ],
    [
      [50, tip(0.4)],
      [90, tip(0.5, 0.4, 'L', 'stick', 0.19)],
    ],
    [
      [50, tip(0.45, 0.4, 'L', 'foot')],
      [90, tip(0.5, 0.4, 'L', 'foot')],
    ],
    [
      [84, tip(0.5, 0.4, 'L', 'foot')],
      [100, tip(0.8, 0.4, 'L', 'foot')],
    ],
    [
      [70, tip(0.45, 0.2)],
      [100, tip(0.5, 0.4)],
    ],
    [
      [40, tip(0.65)],
      [100, tip(0.8)],
    ],
    [
      [40, tip(0.35, 0.6)],
      [90, tip(0.5, 0.6)],
    ],
    [
      [0, tip(0.38)],
      [25, tip(0.5)],
      [75, tip(0.503)],
      [100, tip(0.5)],
    ],
    [
      [0, tip(0.35)],
      [40, tip(0.5)],
      [80, tip(0.4)],
      [96, tip(0.35)],
    ],
  ]) {
    f.reset()
    for (const row of samples) f.frame(...row)
    assert.equal(f.hit(100, 1), null, JSON.stringify(samples))
  }
  assert.ok(reasons.includes('outside compatible zones'))
  assert.ok(reasons.includes('no credible downstroke'))
  assert.ok(reasons.includes('no fresh unused track'))
})

test('concave cutout, boundary, reversed winding, replacement and reset', () => {
  const points = [
    [0.2, 0.2],
    [0.6, 0.2],
    [0.6, 0.35],
    [0.35, 0.35],
    [0.35, 0.6],
    [0.2, 0.6],
    [0.2, 0.2],
  ]
  const f = kit([{ ...snare, points }])
  f.frame(0, tip(0.4))
  f.frame(40, tip(0.5))
  assert.equal(f.hit(40), null)
  f.setZones([{ ...snare, id: 'edit', points: points.reverse() }])
  f.reset()
  assert.equal(f.hit(40), null)
  f.frame(0, tip(0.4, 0.35))
  f.frame(40, tip(0.5, 0.35))
  assert.equal(f.hit(40)?.zoneId, 'edit')
})

test('velocity responds independently to energy and vertical speed', () => {
  function velocity(energy, travel) {
    const f = kit()
    f.frame(0, tip(0.5 - travel))
    f.frame(40, tip(0.5))
    return f.hit(40, energy).velocity
  }
  assert.ok(velocity(0, 0.1) >= 1)
  assert.ok(velocity(0.2, 0.1) < velocity(0.8, 0.1))
  assert.ok(velocity(0.7, 0.04) < velocity(0.7, 0.16))
  assert.equal(velocity(1, 0.36), 127)
})

test('reset clears consumed hits and pending samples while retaining calibration', () => {
  const f = kit()
  const play = () => {
    f.frame(-30, tip(0.4))
    f.frame(0, tip(0.5))
    assert.equal(f.hit(0, NaN), null)
    return f.hit(0)
  }
  const first = play()
  assert.equal(first?.zoneId, 'snare')
  f.reset()
  assert.equal(f.hit(0), null)
  assert.deepEqual(play(), first)
})

test('seeded 60 fps pedal replay with jitter and random frame phase', (context) => {
  const f = kit()
  let seed = 20261231
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const noise = (size) => size * (2 * random() - 1)
  function trials(press, jitter, lag) {
    let hits = 0
    for (let n = 0; n < 1000; n++) {
      f.reset()
      const duration = 55 + 35 * random()
      const travel = press ? 0.025 + 0.035 * random() : 0
      const contact = noise(8)
      const phase = (random() * 1000) / 60
      for (let t = -100 + phase; t <= -lag; t += 1000 / 60) {
        const y = 0.8 - travel * Math.min(1, Math.abs(t - contact) / duration)
        f.frame(t, tip(y + noise(jitter), 0.4 + noise(jitter), 'R', 'foot', 0.9))
      }
      if (f.hit(0)) hits++
    }
    return hits
  }
  const idle = trials(false, 0.008, 0)
  const presses = trials(true, 0.005, 15)
  context.diagnostic(`Idle false positives ${idle}/1000, detected presses ${presses}/1000`)
  assert.ok(idle < 30)
  assert.ok(presses > 950)
})
