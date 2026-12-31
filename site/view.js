import { kit, byId, clamp } from './kit.js'
import { truth } from './demo.js'

const $ = (id) => document.getElementById(id)
const tau = Math.PI * 2
function line(c, x, y, u, v) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.stroke()
}
function oval(c, w, h, y = 0, fill = false) {
  c.beginPath()
  c.ellipse(0, y, w, h, 0, 0, tau)
  if (fill) c.fill()
  c.stroke()
}
function polygon(c, points) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x * 1000, y * 440)
  c.closePath()
}

export function bounds(zone) {
  const xx = zone.points.map((p) => p[0] * 1000),
    yy = zone.points.map((p) => p[1] * 440)
  const x = Math.min(...xx),
    y = Math.min(...yy),
    w = (Math.max(...xx) - x) / 2,
    h = (Math.max(...yy) - y) / 2
  return { x: x + w, y: y + h, w, h }
}

export function tint(image, ctx) {
  const { width: w, height: h, data: d } = image
  const out = ctx.createImageData(w, h),
    gray = new Uint8Array(w * h)
  for (let i = 0; i < gray.length; i++) gray[i] = (d[4 * i] * 2 + d[4 * i + 1] * 3 + d[4 * i + 2]) / 6
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    const y = gray[i],
      edge = Math.max(0, Math.abs(gray[i + 1] - y) + Math.abs(gray[i + w] - y) - 14)
    out.data[j] = 4 + 0.14 * y + edge * 0.32
    out.data[j + 1] = 15 + 0.22 * y + edge * 0.96
    out.data[j + 2] = 30 + 0.28 * y + edge * 1.1
    out.data[j + 3] = 255
  }
  ctx.putImageData(out, 0, 0)
}

function target(c, d, x, y, w, h, hot, custom, points) {
  c.save()
  c.strokeStyle = d.color
  c.fillStyle = d.color + '24'
  c.lineWidth = 2
  c.shadowColor = d.color
  c.shadowBlur = hot ? 22 : 9
  if (custom) {
    polygon(c, points)
    c.fill()
    c.stroke()
  }
  c.translate(x, y)
  c.rotate(custom ? 0 : (d.angle * Math.PI) / 180)
  if (custom) {
    w *= 0.65
    h *= 0.64
    c.globalAlpha = 0.72
  }
  if (hot) {
    c.fillStyle = d.color
    c.globalAlpha = hot * 0.95
    oval(c, w, h, 0, true)
    c.globalAlpha = hot
    c.lineWidth = 3
    c.strokeStyle = '#fff'
    oval(c, w * (1.7 - hot), h * (1.7 - hot))
    c.globalAlpha = 1
    c.fillStyle = '#ffffffba'
  }
  c.lineWidth = hot ? 3 : 2
  c.strokeStyle = hot > 0.48 ? 'white' : d.color
  if (d.shape === 'drum') {
    c.save()
    c.globalAlpha = 0.75
    c.lineWidth = 1.5
    oval(c, w, h, 15)
    for (let i = 0; i <= 14; i++) {
      const a = (Math.PI * i) / 14
      line(c, w * Math.cos(a), h * Math.sin(a), w * Math.cos(a), h * Math.sin(a) + 15)
    }
    c.restore()
    oval(c, w, h, 0, true)
    oval(c, w * 0.91, h * 0.84)
  } else if (d.shape === 'cymbal') {
    oval(c, w, h, 0, true)
    c.lineWidth = 1.3
    for (const r of [0.94, 0.76, 0.22, 0.13]) oval(c, w * r, h * r)
    if (d.id === 'hat') oval(c, w, h, 7)
  } else {
    for (const v of [0, 6]) {
      c.beginPath()
      c.moveTo(-w, v)
      c.lineTo(0, v - h)
      c.lineTo(w, v)
      c.lineTo(0, v + h)
      c.closePath()
      if (!v) c.fill()
      c.stroke()
    }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(c, s * (18 + 8 * i), -6, s * (26 + 8 * i), 6)
  }
  c.fillStyle = 'white'
  oval(c, 4, 4, 0, true)
  c.restore()
}

export function drawMap({ image, zones, flashes, trails, editing, selected, draft }, now) {
  const canvas = $('map'),
    c = canvas.getContext('2d')
  const mobile = canvas.clientWidth < 570
  c.drawImage(image, 0, 0, canvas.width, canvas.height)
  c.save()
  c.scale(1.6, 1.6)
  c.lineJoin = 'round'
  // Keep custom callouts clear of nearby pads and the built-in labels.
  const placed = zones
    .filter((z) => !z.custom)
    .map((z) => {
      const { lx, ly } = byId[z.id]
      return { x: lx, y: ly, w: mobile ? 78 : 58, h: 18 }
    })
  const pads = zones.map(bounds)
  for (const z of zones) {
    const d = byId[z.id],
      custom = z.custom
    const { x, y, w, h } = custom ? bounds(z) : d
    const hot = clamp(1 - (now - (flashes[z.id] ?? -999)) / 270)
    if (editing) {
      const active = z.id === selected
      c.strokeStyle = d.color
      c.fillStyle = d.color + (active ? '52' : '18')
      c.lineWidth = active ? 4 : 2
      polygon(c, z.points)
      c.stroke()
      c.fill()
      if (active && !draft) {
        for (const [px, py] of z.points) {
          c.beginPath()
          c.arc(px * 1000, py * 440, mobile ? 10 : 6, 0, tau)
          c.fillStyle = 'white'
          c.fill()
          c.stroke()
        }
      }
      c.textAlign = 'center'
      c.font = mobile ? 'bold 22px Plex' : 'bold 17px Plex'
      c.fillStyle = 'white'
      c.fillText(d.name.toUpperCase(), x, y + 5)
      continue
    }
    target(c, d, x, y, w, h, hot, custom, z.points)
    const fs = mobile ? 22 : 16
    c.font = 'bold ' + fs + 'px Plex'
    const label = d.name.toUpperCase()
    const r = c.measureText(label).width / 2 + 10
    let lx = d.lx,
      ly = d.ly
    if (mobile && d.id === 'right') {
      lx = 747
      ly = 344
    }
    if (custom) {
      let best = Infinity
      for (const side of [x > 500 ? -1 : 1, x > 500 ? 1 : -1]) {
        for (const offset of [0, -1, 1, -2, 2]) {
          const u = clamp(x + side * (w + r + 30), r + 8, 992 - r)
          const v = clamp(y + offset * (h + 32), 40, 412)
          const overlap = [...pads, ...placed].filter(
            (b) => Math.abs(b.x - u) < b.w + r + 6 && Math.abs(b.y - v) < b.h + 28,
          ).length
          const score = 1000 * overlap + Math.hypot(x - u, y - v) + (v < 84 || v > 370 ? 150 : 0)
          if (score < best) {
            best = score
            lx = u
            ly = v
          }
        }
      }
      placed.push({ x: lx, y: ly, w: r, h: 18 })
    }
    const a = Math.atan2(ly - y, lx - x),
      s = Math.sign(lx - x)
    const rotation = custom ? 0 : (d.angle * Math.PI) / 180
    const u = Math.abs(Math.cos(a - rotation)) / w,
      v = Math.abs(Math.sin(a - rotation)) / h
    const rEdge = 1 / (d.shape === 'pad' ? u + v : Math.hypot(u, v))
    const px = x + rEdge * Math.cos(a),
      py = y + rEdge * Math.sin(a)
    c.lineWidth = hot ? 3.5 : 1.55
    c.strokeStyle = d.color
    c.beginPath()
    c.moveTo(px, py)
    c.lineTo(lx - s * (r + 14), ly)
    c.lineTo(lx, ly)
    c.stroke()
    c.fillStyle = d.color
    c.beginPath()
    c.arc(px, py, 3, 0, tau)
    c.fill()
    c.fillStyle = hot ? '#eaffee' : '#040c19ed'
    if (hot) c.fillStyle = d.color
    c.beginPath()
    c.roundRect(lx - r, ly - fs / 2 - 6, 2 * r, fs + 12, 4)
    c.fill()
    c.strokeStyle = d.color + '99'
    c.lineWidth = 1
    c.stroke()
    c.textAlign = 'center'
    c.fillStyle = hot ? '#071325' : d.color
    c.fillText(label, lx, ly + fs * 0.36)
  }
  if (draft?.length) {
    c.strokeStyle = 'white'
    c.lineWidth = 3
    polygon(c, draft)
    c.stroke()
    for (const [x, y] of draft) {
      c.beginPath()
      c.arc(x * 1000, y * 440, 8, 0, tau)
      c.fillStyle = '#bdff45'
      c.fill()
    }
  }
  if (!editing)
    for (const path of Object.values(trails)) {
      path.forEach(({ x, y, color }, i) => {
        c.strokeStyle = color
        c.globalAlpha = (i + 1) / path.length
        c.lineWidth = 2.8
        if (i) line(c, path[i - 1].x * 1000, path[i - 1].y * 440, x * 1000, y * 440)
        if (i === path.length - 1) {
          c.beginPath()
          c.arc(x * 1000, y * 440, 8, 0, tau)
          c.stroke()
          c.fillStyle = '#fff'
          c.fill()
        }
      })
    }
  c.restore()
}

function icon({ id, shape }) {
  const cymbal = '<ellipse cx="14" cy="9" rx="12" ry="3"/><path d="M14 3v18m-6 3 6-3 6 3M11 6q3-5 6 0"/>'
  const drum =
    '<ellipse cx="14" cy="8" rx="11" ry="4"/><path d="M3 8v10a11 4 0 0022 0V8M8 11v10m6-9v10m6-11v10"/>'
  const pedal =
    '<circle cx="14" cy="13" r="10"/><circle cx="14" cy="13" r="7.5"/><path d="M6 19l-4 6m20-6 4 6M14 23v-8l' +
    (id === 'left' ? '-3' : '3') +
    ' -4"/>'
  return (
    '<svg viewBox="0 0 28 28">' +
    (shape === 'pad'
      ? pedal
      : shape === 'drum'
        ? drum
        : cymbal + (id === 'hat' ? '<ellipse cx="14" cy="13" rx="11" ry="2"/>' : '')) +
    '</svg>'
  )
}
$('instruments').innerHTML = kit
  .map(
    (d) =>
      `<div class="row" style="--c:${d.color}"><div class="name">${icon(d)}${d.name}</div><canvas class="history" width="320" height="56"></canvas><div class="velocity"><i></i><span>—</span></div></div>`,
  )
  .join('')
const rows = [...$('instruments').children]
const pad = (n) => String(Math.floor(n)).padStart(2, '0')
export function dashboard(state, elapsed, now) {
  const { hits, mode, flashes } = state
  $('hits').textContent = String(hits.length).padStart(3, '0')
  $('total').textContent = mode === 'demo' ? ' / ' + truth.length : ''
  $('time').innerHTML =
    pad(elapsed / 60000) +
    ':' +
    pad((elapsed / 1000) % 60) +
    '<span>.' +
    pad((elapsed / 10) % 100) +
    '</span>'
  $('progress').style.width =
    100 * (mode === 'demo' ? elapsed / state.duration : (elapsed % 60000) / 60000) + '%'
  const c = $('wave').getContext('2d')
  c.clearRect(0, 0, 1000, 242)
  c.lineWidth = 1
  c.strokeStyle = '#354858'
  for (let i = 0; i <= 1000; i += 10) {
    line(c, i, 13, i, i % 50 ? 17 : 25)
    line(c, i, 220, i, i % 50 ? 216 : 208)
    if (!(i % 100)) {
      c.strokeStyle = '#20303f'
      line(c, i, 34, i, 201)
      c.strokeStyle = '#354858'
    }
  }
  line(c, 0, 117, 1000, 117)
  const idle = mode === 'preview'
  const center = idle ? 1820 : elapsed
  const events = idle
    ? truth
    : mode === 'demo'
      ? [...hits.slice(-32), ...truth.filter((h) => h.t > elapsed)]
      : hits.slice(-32)
  let j = -1
  for (let x = 0; x <= 1000; x += 4) {
    const t = center + (x - 500) * 2
    while (j + 1 < events.length && events[j + 1].t <= t) j++
    if (j < 0) continue
    const event = events[j],
      age = t - event.t
    const d = byId[event.zoneId]
    const amp = event.velocity ? event.velocity / 127 : event.level * 0.6 + 0.4
    const h =
      amp *
      (0.64 + 0.36 * Math.sin(x * 24.97) ** 2) *
      (88 * Math.exp(-age / (d.shape === 'cymbal' ? 140 : 64)) + 15 * Math.exp(-age / 170))
    if (h < 1) continue
    c.strokeStyle = d.color
    c.globalAlpha = idle || x < 500 ? 1 : 0.4
    c.lineWidth = 2.9
    line(c, x, 117 - h, x, 117 + h)
  }
  c.globalAlpha = 1
  c.strokeStyle = '#fff'
  c.lineWidth = 3
  line(c, 500, 8, 500, 231)
  c.fillStyle = 'white'
  c.fill(new Path2D('M492 4H508L500 16Z M492 234H508L500 222Z'))
  rows.forEach((row, i) => {
    const d = kit[i],
      last = hits.findLast((h) => h.zoneId === d.id)
    const g = row.querySelector('canvas').getContext('2d')
    g.clearRect(0, 0, 320, 56)
    g.strokeStyle = '#324456'
    g.lineWidth = 1
    line(g, 0, 28, 320, 28)
    for (let x = 1; x < 321; x += 53) line(g, x, 22, x, 34)
    g.strokeStyle = d.color
    g.lineWidth = 4
    for (const hit of hits.slice(-128)) {
      if (hit.zoneId !== d.id) continue
      const x = 318 - (elapsed - hit.t) * 0.079
      const h = hit.velocity * 0.18
      line(g, x, 28 - h, x, 28 + h)
    }
    const lit = now - (flashes[d.id] ?? -999) < 230
    row.style.background = lit ? d.color + '16' : ''
    row.style.setProperty('--v', last ? Math.ceil(last.velocity / 8) * 6.25 + '%' : '0%')
    const span = row.querySelector('span')
    span.textContent = last ? String(last.velocity).padStart(3, '0') : '—'
    span.style.color = last ? 'white' : ''
  })
  $('processing').textContent = state.latency == null ? '— ms' : Math.round(state.latency) + ' ms'
  $('device').textContent = state.device == null ? '— ms' : Math.round(state.device) + ' ms'
  if (!$('debug').hidden) scope(state.meter, elapsed)
}
function scope(data, t) {
  const c = $('scope').getContext('2d')
  c.clearRect(0, 0, 1440, 148)
  for (const [key, color] of [
    ['level', '#67e6fa'],
    ['threshold', '#ffad48'],
  ]) {
    c.beginPath()
    c.strokeStyle = color
    c.lineWidth = 2
    for (const p of data) c.lineTo(1440 + (p.t - t) * 0.48, 144 - 138 * Math.sqrt(p[key]))
    c.stroke()
  }
  c.strokeStyle = '#bdff45'
  for (const p of data) if (p.onset) line(c, 1440 + (p.t - t) * 0.48, 0, 1440 + (p.t - t) * 0.48, 148)
}

export function practice(hits) {
  const intervals = hits.slice(1).map((h, i) => h.t - hits[i].t)
  const avg = (values) => values.reduce((a, b) => a + b, 0) / values.length
  const mean = avg(intervals),
    sd = Math.sqrt(avg(intervals.map((v) => (v - mean) ** 2)))
  $('variation').textContent =
    hits.length < 3
      ? 'Play at least three hits to see timing variation.'
      : 'Mean interval ' +
        Math.round(mean) +
        ' ms · Standard deviation ' +
        Math.round(sd) +
        ' ms · Includes rests and changes of rhythm.'
  $('counts').innerHTML = kit
    .map(
      (d) =>
        `<span style="color:${d.color}">${d.name} · ${hits.filter((h) => h.zoneId === d.id).length}</span>`,
    )
    .join('')
}
