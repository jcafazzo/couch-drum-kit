import { markers } from './kit.js'

// Classify saturated tape. Keep the largest connected component per hue
// so that small reflections cannot pull its centroid across the room.
export function track(
  { width: w, height: h, data },
  labels = new Uint8Array(w * h),
  queue = new Int32Array(w * h),
) {
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const r = data[j],
      g = data[j + 1],
      b = data[j + 2]
    labels[i] =
      g > 90 && g > r * 1.42 && g > b * 1.48
        ? 1
        : r > 100 && b > 90 && g < Math.min(r, b) * 0.56 && b > r * 0.63 && r > b * 0.72
          ? 2
          : g > 100 && b > 100 && r < Math.min(g, b) * 0.54 && g > b * 0.72 && b > g * 0.75
            ? 3
            : b > 105 && b > g * 1.75 && b > r * 1.65
              ? 4
              : 0
  }
  const best = []
  function take(i, label, end) {
    if (labels[i] === label) {
      queue[end++] = i
      labels[i] = 0
    }
    return end
  }
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i]
    if (!label) continue
    let n = take(i, label, 0),
      sx = 0,
      sy = 0
    for (let k = 0; k < n; k++) {
      const j = queue[k],
        x = j % w
      sx += x
      sy += Math.floor(j / w)
      if (x) n = take(j - 1, label, n)
      if (x + 1 < w) n = take(j + 1, label, n)
      n = take(j - w, label, n)
      n = take(j + w, label, n)
    }
    if (n >= 5 && n < w * h * 0.025 && n > (best[label]?.n || 0)) {
      best[label] = {
        ...markers[label - 1],
        n,
        x: (sx / n + 0.5) / w,
        y: (sy / n + 0.5) / h,
        confidence: Math.min(1, 0.5 + n / 40),
      }
    }
  }
  return best.filter(Boolean)
}

export async function loadPose() {
  const { FilesetResolver, PoseLandmarker } = await import('./vendor/vision_bundle.mjs')
  const files = await FilesetResolver.forVisionTasks(new URL('vendor/wasm', document.baseURI).href)
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('models/pose.task', document.baseURI).href, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    minTrackingConfidence: 0.45,
  })
}

// Estimate the end along the wrist-to-index direction. A short or
// foreshortened hand falls back toward the forearm.
export function estimate(points, extension) {
  if (!points) return []
  const out = []
  for (let i = 0; i < 2; i++) {
    const wrist = points[15 + i],
      index = points[19 + i],
      elbow = points[13 + i]
    const ankle = points[27 + i],
      heel = points[29 + i],
      toe = points[31 + i]
    const dx = (index.x - wrist.x) * 0.8 + (wrist.x - elbow.x) * 0.2
    const dy = (index.y - wrist.y) * 0.8 + (wrist.y - elbow.y) * 0.2
    const scale = extension / Math.max(0.025, Math.hypot(dx, dy))
    out.push({
      ...markers[i],
      x: wrist.x + dx * scale,
      y: wrist.y + dy * scale,
      confidence: Math.min(wrist.visibility, index.visibility, elbow.visibility),
    })
    out.push({
      ...markers[2 + i],
      x: 0.7 * toe.x + 0.2 * heel.x + 0.1 * ankle.x,
      y: 0.7 * toe.y + 0.2 * heel.y + 0.1 * ankle.y,
      confidence: 0.7 * toe.visibility + 0.2 * heel.visibility + 0.1 * ankle.visibility,
    })
  }
  return out.filter((p) => p.confidence >= 0.4 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)
}
