import { kit, random } from './kit.js'

// Original velocity-layered one-shots. Falling membrane pitch, filtered
// noise, a beater click and inharmonic oscillators for cymbal wash.
function sample(ctx, id, layer, seed) {
  const kick = id === 'left' || id === 'right',
    snare = id === 'snare'
  const fundamental = { left: 54, right: 51, rack: 153, floor: 97, snare: 197 }[id]
  const tail = { hat: 0.13, ride: 1.38, crash1: 1.8, crash2: 2.15 }[id]
  const rate = ctx.sampleRate,
    rand = random(seed)
  const buf = ctx.createBuffer(1, Math.ceil(rate * (tail || 0.65)), rate)
  const data = buf.getChannelData(0)
  const bright = 0.68 + layer * 0.16
  let phase = 0,
    low = 0,
    slow = 0,
    prev = 0
  const bell = { hat: 1045, ride: 779, crash1: 539, crash2: 433 }[id]
  const modes = [1, 1.472, 2.93, 4.15, 5.48, 6.317, 7.21, 8.63, 9.38, 10.76, 12.19, 13.52].map(
    (r) => 2 * Math.PI * r * bell * (1 + 0.008 * rand()),
  )
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      n = 2 * rand() - 1
    low += (n - low) * 0.44
    slow += (low - slow) * 0.21
    const hiss = n - low
    let v
    if (tail) {
      let metal = 0
      for (const freq of modes) metal += Math.sin(t * freq)
      const ping = id === 'ride' ? 0.35 * Math.sin(t * modes[1]) * Math.exp(-t * 6) : 0
      const wash = (0.068 * metal + bright * (0.63 * hiss + 0.18 * (low - slow))) * Math.exp((-5 * t) / tail)
      v = 0.57 * (wash + ping + 0.55 * hiss * Math.exp(-t * 93))
    } else {
      phase +=
        (Math.PI * 2 * fundamental * (1 + (kick ? 3.8 : 0.74) * bright * Math.exp(-t * (kick ? 110 : 74)))) /
        rate
      const body = (Math.sin(phase) + 0.18 * Math.sin(phase * 1.61)) * Math.exp(-t * (snare ? 23 : 12))
      const attack = (hiss + 0.5 * Math.sin(phase * 15)) * bright * Math.exp(-t * 252)
      v = kick
        ? 0.85 * body + 0.83 * attack
        : snare
          ? 0.56 * body + bright * (n - slow) * Math.exp(-t * 18) + 0.48 * attack
          : 0.81 * body + 0.33 * attack + 0.3 * (low - slow) * Math.exp(-t * 18)
    }
    prev += bright * (v - prev)
    data[i] = Math.tanh(prev * 1.6) * Math.min(1, t * 4500, (data.length - i) / 300)
  }
  return buf
}

export function makeKit(ctx) {
  const bus = ctx.createGain(),
    limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.ratio.value = 20
  limiter.knee.value = 2
  limiter.attack.value = 0.001
  limiter.release.value = 0.09
  const clip = ctx.createWaveShaper()
  clip.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.94 * Math.tanh((i - 1024) / 820))
  const analyser = ctx.createAnalyser(),
    samples = new Float32Array(analyser.fftSize)
  bus.connect(limiter).connect(clip).connect(analyser).connect(ctx.destination)
  const bank = Object.fromEntries(
    kit.map(({ id }, i) => [id, [0, 1, 2].map((layer) => sample(ctx, id, layer, 99 + i * 3 + layer))]),
  )
  const active = new Set()
  return {
    play(id, velocity) {
      const v = velocity / 127,
        layer = v < 0.54 ? 0 : v < 0.82 ? 1 : 2
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain()
      source.buffer = bank[id][layer]
      filter.frequency.value = Math.min(ctx.sampleRate * 0.48, 2450 + v * 16400)
      gain.gain.value = 0.12 + 0.75 * v ** 1.45
      source.connect(filter).connect(gain).connect(bus)
      const when = ctx.currentTime
      if (active.size >= 48) active.values().next().value.stop()
      active.add(source)
      source.onended = () => {
        active.delete(source)
        source.disconnect()
        filter.disconnect()
        gain.disconnect()
      }
      source.start(when)
      return { id, velocity, when, layer }
    },
    level() {
      analyser.getFloatTimeDomainData(samples)
      let peak = 0
      for (const v of samples) peak = Math.max(peak, Math.abs(v))
      return peak
    },
  }
}
