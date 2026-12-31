import assert from 'node:assert/strict'

// Independent of the demo decoder. Exercise the video element, frame
// callback timestamps and MediaStream mic input using browser media clocks.
export async function verifyStreams(p) {
  await p.reload()
  await p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 1000
      canvas.height = 440
      const c = canvas.getContext('2d')
      const ctx = new AudioContext()
      await ctx.resume()
      const dest = ctx.createMediaStreamDestination()
      const stream = canvas.captureStream(30)
      stream.addTrack(dest.stream.getAudioTracks()[0])
      let start = Infinity
      window.playStrokes = () => {
        start = ctx.currentTime + 0.16
        for (let i = 0; i < 6; i++) {
          const src = ctx.createBufferSource()
          const buf = ctx.createBuffer(1, Math.round(0.016 * ctx.sampleRate), ctx.sampleRate)
          const data = buf.getChannelData(0)
          for (let j = 0; j < data.length; j++) data[j] = 0.5 * Math.sin(0.19 * j)
          src.buffer = buf
          src.connect(dest)
          src.start(start + i * 0.4 + 0.137)
        }
      }
      function paint() {
        if (!stream.active) {
          ctx.close()
          return
        }
        const t = Math.max(0, (ctx.currentTime - start) * 1000)
        const phase = t % 400
        const fall = Math.max(0, Math.min(1, phase / 136, (300 - phase) / 125))
        c.fillStyle = '#292929'
        c.fillRect(0, 0, 1000, 440)
        c.fillStyle = '#46ff1d'
        c.beginPath()
        c.arc(425, 180 + fall * 82, 11, 0, 7)
        c.fill()
        requestAnimationFrame(paint)
      }
      paint()
      window.mediaFixture = stream
      return stream
    }
  })
  await p.click('#live')
  await p.waitForFunction(() => couchDrums.frames >= 5)
  await p.evaluate(() => playStrokes())
  await p.waitForFunction(() => couchDrums.elapsed > 3100)
  await p.click('#stop')
  const { hits, onsets, scheduled, errors, peak, rejections } = await p.evaluate(() => couchDrums)
  assert.deepEqual(errors, [])
  assert.equal(await p.evaluate(() => mediaFixture.active), false)
  assert.equal(onsets.length, 6)
  assert.ok(hits.length >= 4, JSON.stringify(rejections))
  assert.ok(hits.every((h) => h.zoneId === 'snare'))
  assert.ok(scheduled.every((s) => s.id === 'rack')) // persisted remap
  assert.ok(peak > 0.05)
  return {
    onsets: onsets.length,
    snareHits: hits.length,
    rackSounds: scheduled.length,
    postLimiterPeak: peak,
    rejections,
  }
}
