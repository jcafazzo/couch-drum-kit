import { defaults, markers } from './kit.js'
import { duration, truth, noise, impulses } from './demo.js'
import { createFusion } from './fusion.mjs'
import { track, loadPose, estimate } from './tracker.js'
import { makeKit } from './audio.js'
import { room, paintScene } from './room.js'
import { drawMap, tint, dashboard, practice } from './view.js'
import { editor, restore } from './editor.js'

const $ = (id) => document.getElementById(id)
const background = room()
const display = $('cameraView').getContext('2d', { alpha: false })
function surface(width) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = width * 0.44
  return canvas.getContext('2d', { willReadFrequently: true })
}
const sample = surface(600),
  filtered = surface(600)
const labels = new Uint8Array(600 * 264),
  queue = new Int32Array(labels.length)
const state = {
  mode: 'preview',
  duration,
  zones: restore(),
  image: filtered.canvas,
  errors: [],
  editing: false,
}
let session = null
function clearTake() {
  Object.assign(state, {
    hits: [],
    sounds: [],
    onsets: [],
    meter: [],
    flashes: {},
    trails: {},
    peak: 0,
    latency: null,
    device: null,
    elapsed: 0,
    frames: 0,
    rejections: [],
    tracking: null,
  })
  $('reason').textContent = 'No onsets yet'
  practice([])
}
clearTake()
function status(text, error = false) {
  $('status').textContent = text
  $('status').classList.toggle('error', error)
  $('alert').hidden = !error
  $('alert').textContent = error ? text : ''
}
function preview() {
  paintScene(display, background, 0)
  sample.drawImage(display.canvas, 0, 0, 600, 264)
  tint(sample.getImageData(0, 0, 600, 264), filtered)
  drawMap(state, performance.now())
}
function refresh() {
  drawMap(state, performance.now())
  dashboard(state, state.elapsed, performance.now())
}
preview()
refresh()
document.fonts.ready.then(refresh)
window.addEventListener('resize', refresh)
Object.defineProperty(window, 'couchDrums', {
  get: () => {
    const {
      mode,
      hits,
      sounds,
      onsets,
      errors,
      peak,
      elapsed,
      zones,
      rejections,
      latency,
      device,
      frames,
      tracking,
      trails,
    } = state
    return structuredClone({
      mode,
      running: !!session,
      hits,
      scheduled: sounds,
      onsets,
      errors,
      peak,
      elapsed,
      zones,
      rejections,
      latency,
      device,
      frames,
      tracking,
      trails,
      groundTruth: truth,
      noise,
      duration,
    })
  },
})

function controls() {
  $('live').hidden = $('demo').hidden = !!session
  $('stop').hidden = !session
  $('mode').disabled = !!session
  $('mode').value = session?.demo ? 'tape' : (session?.mode ?? $('mode').value)
  $('edit').disabled = session?.demo || false
  $('source').classList.toggle('active', !!session)
  $('source').textContent = session ? (session.demo ? 'Demo' : 'Live') : 'Preview'
}
function calibration() {
  if (state.mode === 'demo' && !session) {
    state.mode = 'preview'
    clearTake()
  }
  if (session) {
    session.pending = []
    session.fusion.reset()
    if (!state.editing) session.fusion.setZones(state.zones)
  }
}
editor(state, refresh, calibration)
function stop(message = 'Stopped · Ready to play', error = false) {
  const s = session
  if (!s) return
  session = null
  cancelAnimationFrame(s.raf)
  if (s.video) {
    if (s.callback != null) s.video.cancelVideoFrameCallback?.(s.callback)
    s.video.pause()
    s.video.srcObject = null
  }
  s.stream?.getTracks().forEach((t) => t.stop())
  s.pose?.close()
  if (s.node) {
    s.node.port.onmessage = null
    s.node.disconnect()
  }
  s.source?.disconnect()
  s.ctx?.close()
  if (s.demo) {
    state.zones = s.saved
    $('mode').value = s.mode
  }
  state.trails = {}
  state.flashes = {}
  controls()
  preview()
  refresh()
  status(message, error)
}
function fail(s, err) {
  if (session !== s) return
  state.errors.push(err.message)
  const message = s.loadingPose
    ? 'Pose unavailable. Select Color markers and try again.'
    : err.name === 'NotAllowedError'
      ? 'Camera or mic denied. Check site permissions or run the demo.'
      : 'Could not run · ' + err.message
  stop(message, true)
}
$('stop').onclick = () => stop()
window.addEventListener('pagehide', () => stop())

function capture(s, t, frame, tips) {
  const pixels = sample.getImageData(0, 0, 600, 264)
  if (!tips) tips = track(pixels, labels, queue)
  if (!state.editing) s.fusion.pushFrame({ t, tips })
  s.lastFrame = t
  state.frames++
  for (const p of tips) {
    const history = (state.trails[p.id] ??= [])
    history.push({ ...p, t })
  }
  for (const key of Object.keys(state.trails))
    state.trails[key] = state.trails[key].filter((p) => t - p.t < 145)
  if (frame) tint(pixels, filtered)
  if (!s.demo && (!s.lastStatus || t - s.lastStatus > 330)) {
    status(
      (s.pose ? 'Pose' : 'Tape') +
        ' · ' +
        tips.length +
        ' of 4 tracked' +
        (tips.length ? '' : ' · Check Setup'),
    )
    s.lastStatus = t
  }
}

// Decode at 30 fps from the audio play clock, catching up missed frames
// during slow paints. No hit labels or ideal tip coordinates enter fusion.
function decode(s, until) {
  while (s.nextFrame <= until) {
    const final = s.nextFrame + 1000 / 30 > until
    paintScene(sample, background, s.nextFrame)
    capture(s, s.nextFrame, final)
    if (final) paintScene(display, background, s.nextFrame)
    s.nextFrame += 1000 / 30
  }
}
function liveFrame(s, now, meta) {
  if (s !== session) return
  try {
    const { video, ctx } = s
    const captureTime = meta?.captureTime ?? meta?.presentationTime ?? now
    const t = 1000 * (ctx.currentTime - s.start) + captureTime - performance.now()
    // Letterbox the entire sensor into the same coordinates used to edit.
    const k = Math.min(1600 / video.videoWidth, 704 / video.videoHeight)
    const w = k * video.videoWidth,
      h = k * video.videoHeight
    display.fillStyle = '#060b12'
    display.fillRect(0, 0, 1600, 704)
    display.drawImage(video, (1600 - w) / 2, (704 - h) / 2, w, h)
    sample.drawImage(display.canvas, 0, 0, 600, 264)
    const points = s.pose?.detectForVideo(video, captureTime).landmarks[0]
    const tips = s.pose
      ? estimate(points, +$('reach').value).map((p) => ({
          ...p,
          x: 0.5 + ((p.x - 0.5) * w) / 1600,
          y: 0.5 + ((p.y - 0.5) * h) / 704,
        }))
      : null
    capture(s, t, true, tips)
    flush(s)
    if (video.requestVideoFrameCallback)
      s.callback = video.requestVideoFrameCallback((n, m) => liveFrame(s, n, m))
  } catch (err) {
    fail(s, err)
  }
}
function flush(s) {
  while (s.pending.length) {
    const onset = s.pending[0]
    const now = (s.ctx.currentTime - s.start) * 1000
    // Prefer an observation close to contact. Bound waiting when the
    // inference pipeline falls behind instead of recycling stale positions.
    if (
      !s.demo &&
      s.lastFrame < onset.target - 14 &&
      now < Math.max(onset.target, onset.t) + (s.pose ? 58 : 31)
    )
      return
    // If an occluded tip reappears just after the sound, retry against
    // that capture. Never read future pixels or change the audio timestamp.
    let hit = s.fusion.onOnset({ t: onset.target, energy: onset.energy })
    if (!hit) {
      const deadline = onset.target + 14
      if (s.lastFrame < deadline && now < deadline + (s.demo ? 0 : 24)) return
      if (s.lastFrame > onset.target) hit = s.fusion.onOnset({ t: deadline, energy: onset.energy })
    }
    s.pending.shift()
    if (!hit) {
      state.rejections.push({ t: onset.t, reason: s.reason })
      $('reason').textContent = 'Rejected · ' + s.reason
      continue
    }
    hit.t = onset.t
    const voice = state.zones.find((z) => z.id === hit.zoneId).voice
    const sound = s.bank.play(voice, hit.velocity)
    state.latency = Math.max(0, (sound.when - s.start) * 1000 - hit.t)
    state.hits.push(hit)
    state.sounds.push({ ...sound, zoneId: hit.zoneId, latency: state.latency })
    state.flashes[hit.zoneId] = performance.now()
    $('reason').textContent = 'Matched ' + hit.zoneId + ' · velocity ' + hit.velocity + ' · ' + hit.tipId
    if (!$('stats').hidden) practice(state.hits)
  }
}
function audioMessage(s, msg) {
  if (s !== session || state.editing) return
  const t = 1000 * (msg.frame / s.ctx.sampleRate - s.start)
  if (msg.type === 'meter') {
    state.meter.push({ ...msg, t })
    if (state.meter.length > 650) state.meter.shift()
    return
  }
  state.onsets.push({ t, energy: msg.energy })
  if (s.demo) decode(s, Math.max(t, 1000 * (s.ctx.currentTime - s.start)))
  const offset = s.demo ? 0 : +$('offset').value
  s.pending.push({ t, energy: msg.energy, target: t + offset })
  flush(s)
}
function tick(s, now) {
  if (session !== s) return
  try {
    const t = Math.max(0, (s.ctx.currentTime - s.start) * 1000)
    if (s.demo) decode(s, Math.min(t, duration))
    else if (!s.video.requestVideoFrameCallback && s.lastVideo !== s.video.currentTime) {
      s.lastVideo = s.video.currentTime
      liveFrame(s, now)
      if (session !== s) return
    }
    flush(s)
    if (t - s.lastFrame > 170) state.trails = {}
    state.peak = Math.max(state.peak, s.bank.level())
    state.elapsed = s.demo ? Math.min(duration, t) : t
    if (!s.painted || now - s.painted > 24) {
      refresh()
      s.painted = now
    }
    if (s.demo && t >= duration)
      return stop('Demo complete · ' + state.hits.length + ' of ' + truth.length + ' hits')
    s.raf = requestAnimationFrame((n) => tick(s, n))
  } catch (err) {
    fail(s, err)
  }
}
async function start(demo) {
  if (session || state.editing) return
  const s = (session = {
    demo,
    mode: $('mode').value,
    saved: state.zones,
    nextFrame: 8,
    pending: [],
    lastFrame: -Infinity,
    fusion: createFusion({ onReject: (r) => (s.reason = r) }),
  })
  clearTake()
  state.mode = demo ? 'demo' : 'live'
  state.tracking = demo ? 'tape' : $('mode').value
  if (demo) state.zones = defaults()
  s.fusion.setZones(state.zones)
  controls()
  status(demo ? 'Preparing demo…' : 'Waiting for camera and mic…')
  try {
    const ctx = (s.ctx = new AudioContext({ latencyHint: 'interactive' }))
    await ctx.resume()
    if (session !== s) return
    if (!demo) {
      if (!navigator.mediaDevices) throw Error('Camera needs HTTPS or localhost')
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      })
      if (session !== s) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      s.stream = stream
      for (const track of stream.getTracks())
        track.onended = () => {
          if (session === s) stop('Camera or mic disconnected', true)
        }
      const video = (s.video = document.createElement('video'))
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      await video.play()
      if (session !== s) return
      if (state.tracking === 'pose') {
        s.loadingPose = true
        status('Loading local MediaPipe pose…')
        const pose = await loadPose()
        if (session !== s) {
          pose.close()
          return
        }
        s.pose = pose
        s.loadingPose = false
      }
    }
    await ctx.audioWorklet.addModule('./onset.js')
    if (session !== s) return
    s.bank = makeKit(ctx)
    const node = (s.node = new AudioWorkletNode(ctx, 'onsets', {
      channelCount: 1,
      channelCountMode: 'explicit',
    }))
    node.onprocessorerror = () => fail(s, Error('Audio detector stopped'))
    node.port.onmessage = (e) => {
      try {
        audioMessage(s, e.data)
      } catch (err) {
        fail(s, err)
      }
    }
    node.connect(ctx.destination)
    const input = s.stream?.getAudioTracks()[0]?.getSettings().latency
    const latency = (ctx.baseLatency || 0) + (ctx.outputLatency || 0) + (input || 0)
    state.device = latency ? latency * 1000 : null
    if (demo) {
      const source = (s.source = ctx.createBufferSource())
      source.buffer = impulses(ctx)
      source.connect(node)
      s.start = ctx.currentTime + 0.08
      source.start(s.start)
      status('Demo · 30 fps · Color markers')
    } else {
      node.port.postMessage(+$('sensitivity').value)
      s.start = ctx.currentTime
      s.source = ctx.createMediaStreamSource(s.stream)
      s.source.connect(node)
      if (s.video.requestVideoFrameCallback)
        s.callback = s.video.requestVideoFrameCallback((n, m) => liveFrame(s, n, m))
      status('Looking for ' + (s.pose ? 'pose landmarks' : 'colored tape') + '…')
    }
    s.raf = requestAnimationFrame((n) => tick(s, n))
  } catch (err) {
    fail(s, err)
  }
}
$('demo').onclick = () => start(true)
$('live').onclick = () => start(false)

function openPanel(id) {
  for (const btn of document.querySelectorAll('[data-tab]')) {
    const panel = $(btn.dataset.tab)
    panel.hidden = panel.id !== id
    btn.setAttribute('aria-expanded', String(!panel.hidden))
  }
  if (id === 'stats') practice(state.hits)
  if (id) {
    refresh()
    $(id).scrollIntoView({ block: 'nearest' })
  }
}
for (const btn of document.querySelectorAll('[data-tab]')) {
  btn.setAttribute('aria-expanded', 'false')
  btn.onclick = () => openPanel($(btn.dataset.tab).hidden ? btn.dataset.tab : null)
}
$('colors').innerHTML = markers
  .map(
    (m, i) =>
      '<span style="color:' +
      m.color +
      '">● ' +
      ['Stick A', 'Stick B', 'Left foot', 'Right foot'][i] +
      '</span>',
  )
  .join('')
$('mode').onchange = () => {
  $('tapeHelp').hidden = $('mode').value !== 'tape'
  $('poseHelp').hidden = !$('tapeHelp').hidden
  openPanel('settings')
}
for (const input of document.querySelectorAll('input')) {
  input.oninput = () => {
    input.previousElementSibling.textContent =
      input.value + (input.id === 'offset' ? ' ms' : input.id === 'sensitivity' ? '×' : '')
    if (input.id === 'sensitivity' && session && !session.demo) session.node?.port.postMessage(+input.value)
  }
  input.oninput()
}
