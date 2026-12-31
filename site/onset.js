// Fixed sample windows independent of render quantum and display cadence.
export class Detector {
  constructor(rate, emit) {
    this.emit = emit
    this.size = Math.round(rate * 0.002)
    this.lockout = Math.round(rate * 0.037)
    this.base = 0.002
    this.recent = this.n = this.sum = this.peak = this.tick = this.until = 0
    this.pending = null
  }
  input(samples, firstFrame, sensitivity = 1) {
    for (let i = 0; i < samples.length; i++) {
      const x = Math.abs(samples[i])
      this.sum += x * x
      this.peak = Math.max(x, this.peak)
      if (++this.n < this.size) continue
      const frame = firstFrame + i + 1 - this.size
      const level = Math.sqrt(this.sum / this.size)
      const threshold = Math.max(0.009 / sensitivity, (this.base * 3.7) / sensitivity, this.recent * 1.65)
      const onset = level > threshold && frame >= this.until
      if (onset) {
        this.until = frame + this.lockout
        this.pending = { frame, peak: 0, level: 0 }
      }
      if (this.pending) {
        const p = this.pending
        p.peak = Math.max(p.peak, this.peak)
        p.level = Math.max(p.level, level)
        if (frame - p.frame >= this.size * 2) {
          const energy = Math.min(1, Math.sqrt(0.6 * p.peak + 1.3 * p.level))
          this.emit({ type: 'onset', frame: p.frame, energy })
          this.pending = null
        }
      }
      if (onset || ++this.tick >= 3) {
        this.emit({ type: 'meter', frame, level, threshold, onset })
        this.tick = 0
      }
      this.base += 0.012 * (Math.min(level, this.base * 6 + 0.004) - this.base)
      this.recent = Math.max(level, this.recent * 0.86)
      this.sum = this.peak = this.n = 0
    }
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  class OnsetProcessor extends AudioWorkletProcessor {
    constructor() {
      super()
      this.detector = new Detector(sampleRate, (msg) => this.port.postMessage(msg))
      this.sensitivity = 1
      this.port.onmessage = (e) => (this.sensitivity = e.data)
    }
    process(inputs) {
      const channel = inputs[0]?.[0]
      if (channel) this.detector.input(channel, currentFrame, this.sensitivity)
      // Output remains zero. Never monitor the mic or mix the input clip.
      return true
    }
  }
  registerProcessor('onsets', OnsetProcessor)
}
