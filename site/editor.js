import { defaults, kit, byId, clamp } from './kit.js'
import { createFusion } from './fusion.mjs'
import { bounds } from './view.js'

const key = 'couchDrums.zones.v1'
const $ = (id) => document.getElementById(id)
function validate(zones) {
  if (
    zones.length !== 9 ||
    !zones.every((z, i) => z.id === kit[i].id && z.kind === kit[i].kind && Object.hasOwn(byId, z.voice))
  )
    throw Error('Invalid kit')
  createFusion().setZones(zones)
}
export function restore() {
  try {
    const zones = JSON.parse(localStorage.getItem(key))
    validate(zones)
    return zones
  } catch {
    return defaults()
  }
}

export function editor(state, refresh, changed) {
  const canvas = $('map')
  const options = kit.map((d) => '<option value="' + d.id + '">' + d.name + '</option>').join('')
  $('zone').innerHTML = $('voice').innerHTML = options
  let saved, drag
  const current = () => state.zones.find((z) => z.id === state.selected)
  const guide = (text) => ($('guide').textContent = text)
  function select(id) {
    state.selected = $('zone').value = id
    $('voice').value = current().voice
    redraw(false)
  }
  function redraw(on) {
    state.draft = on ? [] : null
    $('draw').textContent = on ? 'Discard' : 'Redraw'
    $('finish').hidden = $('undo').hidden = !on
    $('zone').disabled = $('save').disabled = on
    guide(
      on
        ? 'Tap at least three corners, then Finish.'
        : 'Drag a zone or its white handles. Choose Redraw to trace a new shape.',
    )
    refresh()
  }
  function toggle(on) {
    state.editing = on
    state.draft = drag = null
    $('editor').hidden = !on
    $('mapView').classList.toggle('editing', on)
    $('demo').disabled = $('live').disabled = on
    if (on) {
      saved = structuredClone(state.zones)
      select('snare')
      $('mapView').scrollIntoView({ block: 'nearest' })
    }
    changed()
    refresh()
  }
  $('edit').onclick = () => toggle(true)
  $('zone').onchange = (e) => select(e.target.value)
  $('voice').onchange = (e) => (current().voice = e.target.value)
  $('draw').onclick = () => redraw(!state.draft)
  $('undo').onclick = () => {
    state.draft.pop()
    refresh()
  }
  $('finish').onclick = () => {
    try {
      createFusion().setZones([{ ...current(), points: state.draft }])
      Object.assign(current(), { points: state.draft, custom: true })
      redraw(false)
    } catch {
      guide('Draw a polygon with at least three corners and some area.')
    }
  }
  $('reset').onclick = () => {
    state.zones = defaults()
    select('snare')
  }
  $('cancel').onclick = () => {
    state.zones = saved
    toggle(false)
  }
  $('save').onclick = () => {
    try {
      validate(state.zones)
    } catch {
      return guide('A zone has no area. Redraw it or reset the map.')
    }
    try {
      localStorage.setItem(key, JSON.stringify(state.zones))
    } catch {
      return guide('Browser storage unavailable. Allow site storage to save, or cancel.')
    }
    toggle(false)
  }
  function xy(e) {
    const r = canvas.getBoundingClientRect()
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]
  }
  canvas.onpointerdown = (e) => {
    if (!state.editing || !e.isPrimary) return
    e.preventDefault()
    const [x, y] = xy(e)
    if (state.draft) {
      state.draft.push([x, y])
      refresh()
      return
    }
    const distance = ([u, v]) => Math.hypot((u - x) * canvas.clientWidth, (v - y) * canvas.clientHeight)
    const near = (points) => points.map((p, i) => ({ i, d: distance(p) })).sort((a, b) => a.d - b.d)[0]
    let vertex = near(current().points)
    const center = bounds(current())
    if (
      vertex.d > (e.pointerType === 'touch' ? 15 : 10) ||
      distance([center.x / 1000, center.y / 440]) < vertex.d
    ) {
      const z = [current(), ...state.zones].find((z) =>
        z.points.reduce((inside, [a, b], i, list) => {
          const [u, v] = list.at(i - 1)
          return b > y !== v > y && x < a + ((u - a) * (y - b)) / (v - b) ? !inside : inside
        }, false),
      )
      if (!z) return
      select(z.id)
      vertex = null
    }
    canvas.setPointerCapture(e.pointerId)
    drag = { x, y, points: current().points, idx: vertex?.i }
  }
  canvas.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return
    const [x, y] = xy(e)
    let dx = x - drag.x,
      dy = y - drag.y
    const { points, idx } = drag
    if (idx == null) {
      for (const [u, v] of points) {
        dx = clamp(dx, -u, 1 - u)
        dy = clamp(dy, -v, 1 - v)
      }
    }
    current().points = points.map(([u, v], i) =>
      idx == null || i === idx ? [clamp(u + dx), clamp(v + dy)] : [u, v],
    )
    current().custom = true
    refresh()
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => (drag = null)
}
