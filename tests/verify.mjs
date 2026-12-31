import { verifyStreams } from './live-stream.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { serve } from './server.mjs'

const server = await serve()
const errors = []
const report = { passed: false, errors }
let browser
const shot = async (p, name, fullPage = false) =>
  p.screenshot({ path: 'docs/screenshots/' + name + '.png', fullPage })
const inspect = (p) => p.evaluate(() => window.couchDrums)
const wait = (p, fn) => p.waitForFunction(fn, null, { timeout: 18000 })
async function open(viewport, touch = false) {
  const p = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch })
  p.setDefaultTimeout(7000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('request', (r) => {
    if (!r.url().startsWith(server.url + '/')) errors.push('External request ' + r.url())
  })
  p.on('requestfailed', (r) => errors.push('Failed ' + r.url()))
  await p.addInitScript(() => {
    window.tracks = []
    window.calls = []
    const native = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      calls.push(constraints)
      const stream = await native(constraints)
      tracks.push(...stream.getTracks())
      return stream
    }
  })
  await p.goto(server.url)
  await p.evaluate(() => document.fonts.ready)
  await p.waitForSelector('#demo:enabled')
  assert.equal(await p.evaluate(() => calls.length), 0)
  return p
}
async function width(p) {
  const w = await p.evaluate(() => ({ window: innerWidth, page: document.documentElement.scrollWidth }))
  assert.ok(w.page <= w.window, JSON.stringify(w))
  return w.page
}
async function edit(p, touch, name) {
  const press = (s) => (touch ? p.tap(s) : p.click(s))
  const pad = async () => (await inspect(p)).zones.find((z) => z.id === 'snare').points
  const cdp = touch ? await p.context().newCDPSession(p) : null
  async function pointer(from, to) {
    const box = await p.locator('#map').boundingBox()
    const xy = ([x, y]) => ({ x: box.x + x * box.width, y: box.y + y * box.height })
    const a = xy(from)
    if (!to) return touch ? p.touchscreen.tap(a.x, a.y) : p.mouse.click(a.x, a.y)
    const b = xy(to)
    if (touch) {
      for (const [type, touchPoints] of [
        ['touchStart', [a]],
        ['touchMove', [b]],
        ['touchEnd', []],
      ]) {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
      }
    } else {
      await p.mouse.move(a.x, a.y)
      await p.mouse.down()
      await p.mouse.move(b.x, b.y, { steps: 4 })
      await p.mouse.up()
    }
  }
  await press('#edit')
  await width(p)
  const original = await pad()
  await pointer([0.425, 0.587], [0.48, 0.64])
  const moved = await pad()
  assert.ok(
    moved.every((point, i) => point[0] - original[i][0] > 0.04),
    'whole-zone drag',
  )
  await pointer(moved[0], [0.622, 0.66])
  const changed = await pad()
  assert.ok(changed[0][0] > 0.61, 'vertex drag')
  assert.deepEqual(changed.slice(1), moved.slice(1))
  await press('#save')
  await p.reload()
  assert.deepEqual(await pad(), changed)
  await press('#edit')
  await press('#draw')
  await pointer([0.33, 0.52])
  await pointer([0.51, 0.54])
  await press('#finish')
  assert.ok(await p.isVisible('#undo'))
  await pointer([0.54, 0.69])
  await pointer([0.32, 0.68])
  await press('#finish')
  await p.selectOption('#voice', 'rack')
  await width(p)
  if (touch) await shot(p, name + '-calibration', true)
  await press('#save')
  const zones = (await inspect(p)).zones
  assert.equal((await pad()).length, 4)
  await p.reload()
  assert.deepEqual((await inspect(p)).zones, zones)
  assert.equal(zones[2].voice, 'rack')
  await press('#edit')
  await press('#reset')
  assert.deepEqual(await pad(), original)
  await press('#cancel')
  assert.deepEqual((await inspect(p)).zones, zones)
  if (cdp) await cdp.detach()
  return zones
}
async function demo(p, touch, name, zones) {
  const saved = () => p.evaluate(() => JSON.stringify(localStorage))
  const before = await saved()
  if (touch) await p.tap('#demo')
  else await p.click('#demo')
  await wait(p, () => couchDrums.frames > 0)
  assert.notDeepEqual((await inspect(p)).zones, zones)
  await wait(p, () => couchDrums.hits.length >= 28)
  await shot(p, name + '-demo', touch)
  await p.click('[data-tab="debug"]')
  await width(p)
  await wait(p, () => !couchDrums.running)
  const r = await inspect(p)
  assert.deepEqual(r.errors, [])
  assert.equal(r.elapsed, r.duration)
  assert.equal(r.onsets.length, r.groundTruth.length + r.noise.length)
  assert.deepEqual(
    r.hits.map((h) => h.zoneId),
    r.groundTruth.map((h) => h.zoneId),
  )
  assert.equal(new Set(r.hits.map((h) => h.zoneId)).size, 9)
  const delta = r.hits.map((h, i) => Math.abs(h.t - r.groundTruth[i].t))
  assert.ok(Math.max(...delta) < 3)
  assert.ok(r.hits.every((h) => h.velocity >= 1 && h.velocity <= 127))
  assert.equal(r.rejections.length, r.noise.length)
  assert.ok(r.rejections.every((x, i) => x.reason && Math.abs(x.t - r.noise[i]) < 3))
  assert.deepEqual(
    r.scheduled.map((s) => s.id),
    r.hits.map((h) => h.zoneId),
  )
  assert.equal(new Set(r.scheduled.map((s) => s.layer)).size, 3)
  assert.ok(r.peak > 0.05 && r.peak < 1)
  assert.ok(r.frames >= 320)
  assert.deepEqual(r.zones, zones)
  assert.equal(await saved(), before)
  assert.equal(await p.evaluate(() => calls.length), 0)
  if (!touch) await shot(p, 'desktop-debug', true)
  await p.click('[data-tab="stats"]')
  assert.match(await p.innerText('#variation'), /Standard deviation/)
  assert.equal(await p.locator('#counts span').count(), 9)
  await width(p)
  await p.click('#demo')
  await wait(p, () => couchDrums.hits.length >= 1)
  await p.click('#stop')
  assert.equal((await inspect(p)).running, false)
  assert.equal(await saved(), before)
  const latency = r.scheduled.map((s) => s.latency).sort((a, b) => a - b)
  return {
    durationMs: r.duration,
    decodedFrames: r.frames,
    onsets: r.onsets.length,
    hits: r.hits.length,
    matchedInOrder: true,
    perZone: Object.fromEntries(zones.map((z) => [z.id, r.hits.filter((h) => h.zoneId === z.id).length])),
    maxOnsetErrorMs: Math.max(...delta),
    rejectedNoise: r.rejections,
    scheduled: r.scheduled.length,
    velocityLayers: [...new Set(r.scheduled.map((s) => s.layer))].sort(),
    postLimiterPeak: r.peak,
    processingMedianMs: latency[Math.floor(latency.length / 2)],
    processingMaxMs: latency.at(-1),
    browserLatencyEstimateMs: r.device,
    mediaRequests: 0,
    stopAndRestart: true,
    savedZonesPreserved: true,
  }
}

async function live(p) {
  const results = {}
  for (const mode of ['tape', 'pose']) {
    await p.selectOption('#mode', mode)
    await width(p)
    await p.click('#live')
    await wait(p, () => couchDrums.frames >= 8 || !couchDrums.running)
    const r = await inspect(p)
    assert.deepEqual(r.errors, [])
    assert.equal(r.tracking, mode)
    assert.ok(r.frames >= 8)
    assert.equal(await p.evaluate(() => tracks.filter((t) => t.readyState === 'live').length), 2)
    await p.click('#stop')
    assert.equal(await p.evaluate(() => tracks.every((t) => t.readyState === 'ended')), true)
    results[mode] = { frames: r.frames, releasedBothTracks: true }
  }
  assert.equal(await p.evaluate(() => calls.length), 2)
  assert.deepEqual(await p.evaluate(() => calls[0].audio), {
    autoGainControl: false,
    echoCancellation: false,
    noiseSuppression: false,
    channelCount: 1,
  })
  await p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Denied', 'NotAllowedError')
    }
  })
  await p.click('#live')
  await wait(p, () => !couchDrums.running)
  assert.match(await p.innerText('#status'), /denied/)
  assert.ok(await p.isEnabled('#demo'))
  results.denialHandled = true
  // Simulate a local loader exception without touching the actual model.
  await p.route('**/vendor/vision_bundle.mjs', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'throw Error("test loader failure")',
    }),
  )
  await p.reload()
  await p.selectOption('#mode', 'pose')
  await p.click('#live')
  await wait(p, () => !couchDrums.running)
  assert.match(await p.innerText('#status'), /Pose unavailable/)
  assert.ok(await p.evaluate(() => tracks.length === 2 && tracks.every((t) => t.readyState === 'ended')))
  results.poseLoadFailureReleasedTracks = true
  await p.unroute('**/vendor/vision_bundle.mjs')
  await p.reload()
  // Stop while a simulated permission prompt is still pending.
  await p.evaluate(() => {
    const native = navigator.mediaDevices.getUserMedia
    navigator.mediaDevices.getUserMedia = (constraints) =>
      new Promise((resolve) => {
        window.grantLater = () => resolve(native(constraints))
      })
  })
  await p.click('#live')
  await wait(p, () => typeof window.grantLater === 'function')
  await p.click('#stop')
  await p.evaluate(() => grantLater())
  await wait(p, () => tracks.length === 2 && tracks.every((t) => t.readyState === 'ended'))
  assert.equal((await inspect(p)).running, false)
  results.lateGrantReleasedTracks = true
  return results
}
try {
  await mkdir('docs/screenshots', { recursive: true })
  browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  })
  report.browser = browser.version()
  for (const [name, viewport, touch] of [
    ['desktop', { width: 1440, height: 900 }, false],
    ['mobile', { width: 390, height: 844 }, true],
  ]) {
    console.log('Checking', name)
    const p = await open(viewport, touch)
    const result = (report[name] = { viewport, touch, scrollWidth: await width(p) })
    await shot(p, name + '-preview')
    if (touch) await shot(p, 'mobile-full', true)
    const zones = await edit(p, touch, name)
    result.calibration = 'zone + vertex drag, redraw, remap, reload and reset/cancel passed'
    result.demo = await demo(p, touch, name, zones)
    console.log(result.demo)
    if (!touch) {
      report.chromiumFakeMedia = await live(p)
      report.generatedLiveStream = await verifyStreams(p)
    }
    await p.close()
  }
  assert.deepEqual(errors, [])
  report.passed = true
} catch (e) {
  errors.push(e.message)
  throw e
} finally {
  await browser?.close()
  server.close()
  await writeFile('verify-results.json', JSON.stringify(report, null, 2) + '\n')
}
