import test from 'node:test'
import assert from 'node:assert/strict'
import { Detector } from '../site/onset.js'
import { defaults } from '../site/kit.js'
import { createFusion } from '../site/fusion.mjs'
import { track, estimate } from '../site/tracker.js'

test('sample clock survives irregular input sizes, echoes and 40 ms rolls', () => {
  for (const rate of [44100, 48000, 96000]) {
    const data = new Float32Array(rate)
    for (let i = 0; i < data.length; i++) data[i] = 0.003 * Math.sin(i * 0.1)
    const times = [100, 140, 180, 220, 303, 710]
    for (const [i, t] of times.entries()) {
      const start = Math.round((rate * t) / 1000)
      data.fill(0.22 + i * 0.1, start, start + Math.floor(rate * 0.004))
      const echo = start + Math.floor(0.019 * rate)
      data.fill(0.14, echo, echo + 52)
    }
    const hits = []
    const detector = new Detector(rate, (e) => {
      if (e.type === 'onset') hits.push(e)
    })
    for (let i = 0; i < data.length; i += 113) detector.input(data.subarray(i, i + 113), i)
    assert.equal(hits.length, times.length)
    hits.forEach((h, i) => {
      assert.ok(Math.abs((h.frame * 1000) / rate - times[i]) <= 2.1)
      assert.ok(h.energy > 0 && h.energy <= 1)
    })
    assert.ok(hits.at(-1).energy > hits[0].energy)
  }
})

test('threshold adapts to sustained room level and recovers in quiet', () => {
  const meter = []
  const detector = new Detector(48000, (e) => {
    if (e.type === 'meter') meter.push(e)
  })
  detector.input(new Float32Array(48000).fill(0.02), 0)
  assert.ok(meter.at(-1).threshold > 0.06)
  assert.equal(meter.filter((p) => p.onset).length, 1)
  detector.input(new Float32Array(48000), 48000)
  assert.ok(meter.at(-1).threshold < 0.01)
})

test('invalid geometry rejected without losing the previous map', () => {
  const f = createFusion()
  const zones = defaults()
  f.setZones(zones)
  for (const points of [
    [],
    [
      [0, 0],
      [0.5, 0.5],
      [1, 1],
    ],
    [
      [0, 0],
      [-1, 0],
      [1, 1],
    ],
    [
      [0, 0],
      [NaN, 0.5],
      [1, 1],
    ],
  ]) {
    assert.throws(() => f.setZones([{ ...zones[0], points }]))
  }
  for (const [t, y] of [
    [0, 0.6],
    [50, 0.82],
  ])
    f.pushFrame({ t, tips: [{ kind: 'foot', id: 'L', x: 0.395, y, confidence: 1 }] })
  assert.equal(f.onOnset({ t: 50, energy: 0.5 }).zoneId, 'left')
})

test('30 fps floor strike wins over an accelerating diagonal passing through rack', () => {
  const f = createFusion()
  f.setZones(defaults())
  for (const [t, x, y, u, v] of [
    [0, 377, 92, 574, 135],
    [33, 392, 114, 575, 165],
    [67, 404, 146, 571, 190],
  ]) {
    f.pushFrame({
      t,
      tips: [
        [x, y],
        [u, v],
      ].map(([x, y], id) => ({ x: x / 1000, y: y / 440, kind: 'stick', confidence: 1, id })),
    })
  }
  assert.equal(f.onOnset({ t: 80, energy: 0.8 })?.zoneId, 'floor')
})

test('blob tracking selects a connected region and separates feet from sticks', () => {
  const width = 100,
    height = 80,
    data = new Uint8ClampedArray(width * height * 4)
  for (const [x, y, color, r] of [
    [10, 20, [47, 226, 14], 5],
    [60, 40, [25, 60, 210], 4],
    [80, 55, [30, 254, 12], 3],
  ]) {
    for (let u = x - r; u < x + r; u++)
      for (let v = y - r; v < y + r; v++) data.set(color, 4 * (v * width + u))
  }
  assert.deepEqual(
    track({ width, height, data }).map((p) => [p.kind, p.x, p.y]),
    [
      ['stick', 0.1, 0.25],
      ['foot', 0.6, 0.5],
    ],
  )
})

test('pose extends beyond wrist, combines toe/heel/ankle and gates weak landmarks', () => {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  points[19].x = 0.55
  points[13].x = 0.44
  points[16].visibility = 0.1
  points[31].y = 0.9
  points[29].y = 0.84
  points[27].y = 0.8
  const tips = estimate(points, 0.15)
  assert.equal(tips.length, 3)
  assert.equal(tips[0].x, 0.65)
  assert.ok(Math.abs(tips[1].y - 0.878) < 1e-6)
})
