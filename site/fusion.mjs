// Distances are fractions of the image. Speeds are image heights per second.
const WINDOW = 100
const KEEP = 500 // allow late frames and onsets without using future samples
const MAX_AGE = 60
const MIN_SCORE = 0.14
const profiles = {
  stick: { travel: 0.019, speed: 0.32, scale: 2.5, reach: 0.12, maxSpeed: 18 },
  foot: { travel: 0.012, speed: 0.18, scale: 1.1, reach: 0.065, maxSpeed: 8 },
}
const clamp = (x) => Math.max(0, Math.min(1, x))
const validKind = (k) => k === 'stick' || k === 'foot'

function polygon({ id, kind, points }) {
  if (
    id == null ||
    !validKind(kind) ||
    !Array.isArray(points) ||
    points.length < 3 ||
    !points.every(
      (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
    )
  ) {
    throw new TypeError('Expected a normalized stick or foot polygon')
  }
  const edges = []
  let area2 = 0
  let perimeter = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i] ?? []
    const [u, v] = points[(i + 1) % points.length] ?? []
    const dx = u - x,
      dy = v - y
    const len2 = dx * dx + dy * dy
    if (!len2) continue // repeated vertex, including an explicit closing vertex
    edges.push({ x, y, dx, dy, len2 })
    area2 += x * v - y * u
    perimeter += Math.sqrt(len2)
  }
  if (Math.abs(area2) < 1e-10) throw new RangeError('Zone has no area')
  return { id, kind, edges, radius: Math.abs(area2) / perimeter }
}

// Even-odd containment plus distance to the nearest finite edge. This also
// resolves boundaries, arbitrary winding, narrow targets and concave pads.
function spatialFit(zone, x, y) {
  let inside = false,
    nearest2 = Infinity
  for (const e of zone.edges) {
    const rx = x - e.x,
      ry = y - e.y
    if (ry < 0 !== ry < e.dy && rx < (ry * e.dx) / e.dy) inside = !inside
    const s = clamp((rx * e.dx + ry * e.dy) / e.len2)
    nearest2 = Math.min(nearest2, (rx - s * e.dx) ** 2 + (ry - s * e.dy) ** 2)
  }
  const d = Math.sqrt(nearest2)
  if (inside || d < 1e-9) return 0.86 + 0.14 * clamp(d / zone.radius)
  const margin = Math.min(0.018, 0.4 * zone.radius)
  return d > margin ? 0 : 0.8 - (0.5 * d) / margin
}

// Fit both coordinates against actual sample times over the end of the
// downstroke. Anchor the projection at the measured tip to avoid filter lag.
function fit(points, start, end) {
  const p = points[end]
  let span = 0
  let w = 0,
    st = 0,
    sx = 0,
    sy = 0,
    stt = 0,
    stx = 0,
    sty = 0
  for (let i = end; i >= start; i--) {
    const q = points[i]
    // Keep a longer baseline when a dropped frame would leave only a
    // single observation or a very noisy difference of adjacent samples.
    if (p.t - q.t > 68 && span >= 12) break
    span = p.t - q.t
    const dt = -span / 1000
    const c = q.confidence
    w += c
    st += c * dt
    sx += c * q.x
    sy += c * q.y
    stt += c * dt * dt
    stx += c * dt * q.x
    sty += c * dt * q.y
  }
  const denom = w * stt - st * st
  return { vx: (w * stx - st * sx) / denom, vy: (w * sty - st * sy) / denom }
}

// A lift, a strike and a rebound each have a direction. Repeated direction
// changes inside those legs suggest tracker jitter, especially on small taps.
function excessTravel(samples, start, end) {
  let total = 0,
    side = 0,
    priorPeak = samples[0].y
  for (let i = 1; i < samples.length; i++) {
    total += Math.abs(samples[i].y - samples[i - 1].y)
    side += Math.abs(samples[i].x - samples[i - 1].x)
    if (i < start) priorPeak = Math.max(priorPeak, samples[i].y)
  }
  const prior = priorPeak - samples[0].y + Math.abs(priorPeak - samples[start].y)
  const strike = samples[end].y - samples[start].y
  const rebound = samples[end].y - samples.at(-1).y
  const lateralJitter = side - Math.abs(samples.at(-1).x - samples[0].x)
  return total - prior - strike - rebound + 0.3 * lateralJitter
}

function downstroke(points, t, profile, previous) {
  // Only use the contiguous run following the last occlusion.
  for (let i = points.length - 1; i > 0; i--) {
    if (points[i].t - points[i - 1].t > 70) {
      points = points.slice(i)
      break
    }
  }
  const last = points.at(-1)
  if (points.length < 2) return null

  // Find the latest bottom, then the preceding lift. Ignore small reversals
  // from tracking jitter. Earlier, faster swings belong to other onsets.
  const slop = profile.travel * 0.5
  let end = points.length - 1
  for (let i = end - 1; i >= 0; i--) {
    if (points[i].y < points[end].y - slop) break
    if (points[i].y > points[end].y) end = i
  }
  let start = end
  for (let i = end - 1; i >= 0; i--) {
    if (points[i].y > points[start].y + slop) break
    if (points[i].y < points[start].y) start = i
  }
  const drop = points[end].y - points[start].y
  if (drop < profile.travel) return null

  // A single bad coordinate in an otherwise parked track can look like a
  // very fast lift or strike. Only apply this veto with close-set samples
  // and evidence of a return, since slow cameras often miss the approach.
  if (points.length >= 4 && end === start + 1 && points[end].t - points[start].t <= 22) {
    const parked = (p) => Math.abs(p.y - points[0].y) <= slop
    if (parked(last) && points.filter((p) => !parked(p)).length === 1) return null
  }

  // Keep legitimate lifts before a light press. Penalize reversals within
  // each leg of the motion, before trimming any hold at the bottom.
  if (drop < 1.75 * profile.travel && excessTravel(points, start, end) > 0.33 * drop) return null

  // A tiny dip isolated between two frames needs a corroborating lift
  // at high fps. Sparse cameras may only see those two frames.
  if (
    drop < 1.45 * profile.travel &&
    end === start + 1 &&
    points[end].t - points[start].t < 25 &&
    !points.slice(0, start).some((q) => q.y - points[start].y > profile.travel * 1.5)
  )
    return null

  // A marker can continue sinking into a cushion after contact. Repeating
  // on that pad requires a lift, but a roll may move to a lower pad.
  let needsLift = false
  if (t - previous.used <= WINDOW) {
    let deepest = previous.bottom
    for (let i = 0; i < start; i++) deepest = Math.max(deepest, points[i].y)
    needsLift = deepest - points[start].y < slop
  }

  // Date a flat landing by first arrival. A short rebound is evidence of
  // contact, but cannot keep an old swing live under a parked marker.
  const bottom = points[end].y
  while (end > start && bottom - points[end - 1].y <= slop * 0.65) end--
  const p = points[end],
    a = points[start]
  const age = t - p.t,
    span = p.t - a.t
  if (age > MAX_AGE || span < 7 || last.t - p.t > 36) return null
  if (bottom - last.y > slop && age > 36) return null
  if (Math.abs(p.x - a.x) > 1.5 * drop + 0.02) return null

  const { vx, vy } = fit(points, start, end)
  const speed = Math.hypot(vx, vy)
  if (!(vy >= profile.speed) || speed > profile.maxSpeed) return null
  const confidence = Math.sqrt(a.confidence * p.confidence)
  const strength = Math.log1p(vy / profile.scale)
  // Prefer a direct approach when a second tip sweeps across a nearby
  // zone at comparable vertical speed. Keep diagonal fills viable.
  const direction = 1 - 0.35 * clamp((2 * Math.abs(vx)) / vy)
  const quality =
    direction *
    confidence *
    (0.3 + strength) *
    (1 - (0.48 * age) / MAX_AGE) *
    (0.7 + 0.3 * clamp(drop / (2 * profile.travel)))
  const positions = [{ x: p.x, y: p.y, weight: 1 }]

  // Only predict across missing time, never through a measured stop or lift.
  if (p === last && age > 0) {
    const dt = Math.min(age / 1000, 0.045, profile.reach / speed)
    for (const fraction of [1, 0.5]) {
      positions.push({
        x: clamp(p.x + fraction * dt * vx),
        y: clamp(p.y + fraction * dt * vy),
        weight: fraction === 1 ? 0.96 : 0.87,
      })
    }
  }
  return { contact: p.t, positions, quality, strength, bottom, needsLift }
}

/**
 * Feed capture timestamps in ms and stable ids per kind. Submit audio
 * onsets in time order. Optional onReject(reason) is for debug readouts.
 */
export function createFusion({ onReject } = {}) {
  const tracks = { stick: new Map(), foot: new Map() }
  let zones = [],
    newest = -Infinity,
    lastHit = -Infinity

  function reset() {
    tracks.stick.clear()
    tracks.foot.clear()
    newest = lastHit = -Infinity
  }

  function setZones(list) {
    zones = list.map(polygon)
  }

  function pushFrame({ t, tips }) {
    if (!Number.isFinite(t) || t < newest - KEEP) return
    newest = Math.max(newest, t)
    for (const group of Object.values(tracks)) {
      for (const [id, { samples }] of group) {
        while (samples.length && samples[0].t < newest - KEEP) samples.shift()
        if (!samples.length) group.delete(id)
      }
    }
    for (const { id, kind, x, y, confidence } of tips) {
      if (
        !validKind(kind) ||
        id == null ||
        ![x, y, confidence].every(Number.isFinite) ||
        confidence < 0.4 ||
        x < 0 ||
        x > 1 ||
        y < 0 ||
        y > 1
      )
        continue
      const group = tracks[kind]
      if (!group.has(id)) group.set(id, { samples: [], used: -Infinity })
      const { samples } = group.get(id)
      let i = samples.length
      while (i && samples[i - 1].t > t) i--
      const sample = { t, x, y, confidence: clamp(confidence) }
      if (i > 0 && samples[i - 1].t === t) {
        if (samples[i - 1].confidence < sample.confidence) samples[i - 1] = sample
      } else {
        samples.splice(i, 0, sample)
      }
    }
  }

  function reject(reason) {
    onReject?.(reason)
    return null
  }

  function onOnset({ t, energy }) {
    if (!Number.isFinite(t) || !Number.isFinite(energy) || energy < 0) return reject('invalid onset')
    if (t <= lastHit) return reject('duplicate or out-of-order onset')
    let best = null,
      recent = false,
      moving = false,
      blocked = false
    for (const kind of ['stick', 'foot']) {
      const profile = profiles[kind]
      for (const [tipId, track] of tracks[kind]) {
        const points = track.samples.filter((p) => p.t >= t - WINDOW && p.t <= t && p.t > track.used)
        if (!points.length || t - points.at(-1).t > MAX_AGE) continue
        recent = true
        if (t - track.used < 35) continue
        const stroke = downstroke(points, t, profile, track)
        if (!stroke || stroke.contact <= lastHit) continue
        moving = true
        for (const zone of zones) {
          if (zone.kind !== kind) continue
          for (const { x, y, weight } of stroke.positions) {
            const score = stroke.quality * weight * spatialFit(zone, x, y)
            if (score <= (best?.score ?? 0)) continue
            if (stroke.needsLift && (track.zoneId === zone.id || spatialFit(zone, track.x, track.y))) {
              blocked = true
              continue
            }
            best = { score, track, zoneId: zone.id, tipId, x, y, stroke }
          }
        }
      }
    }
    if (!recent) return reject('no fresh unused track')
    if (!moving) return reject('no credible downstroke')
    if (!best && blocked) return reject('repeat without lift')
    if (!best) return reject('outside compatible zones')
    if (best.score < MIN_SCORE) return reject('weak motion and position evidence')
    const { zoneId, tipId, x, y, stroke, track } = best
    lastHit = t
    Object.assign(track, { used: t, bottom: stroke.bottom, zoneId, x, y })
    const intensity = 0.65 * clamp(energy) ** 0.7 + 0.35 * clamp(stroke.strength / Math.log(3))
    return { zoneId, tipId, x, y, velocity: 1 + Math.round(126 * intensity), t }
  }

  return { setZones, pushFrame, onOnset, reset }
}
