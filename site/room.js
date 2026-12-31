import { random } from './kit.js'
import { motion } from './demo.js'

// The room is painted once at double resolution. The moving foreground
// is composited into the same camera raster that the tape detector reads.
export function room() {
  const canvas = document.createElement('canvas')
  canvas.width = 2000
  canvas.height = 880
  const c = canvas.getContext('2d'),
    rand = random(7745)
  c.scale(2, 2)
  function grad(x, y, u, v, ...colors) {
    const g = c.createLinearGradient(x, y, u, v)
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s))
    return g
  }
  const vertical = (a, b, ...colors) => grad(0, a, 0, b, ...colors)
  function path(d, fill, stroke, width = 1) {
    const p = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke(p)
    }
    return p
  }
  function rect(x, y, w, h, f, r = 0) {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = f
    c.fill()
  }
  function oval(x, y, w, h, f, a = 0) {
    c.beginPath()
    c.ellipse(x, y, w, h, a, 0, Math.PI * 2)
    c.fillStyle = f
    c.fill()
  }
  const line = (x, y, u, v, s, w = 1) => path('M' + x + ' ' + y + 'L' + u + ' ' + v, null, s, w)
  const ink = '#211d2e'
  rect(0, 0, 1000, 340, grad(246, 0, 840, 280, '#ffc18b', '#bc7463', '#644354', '#362c46'))
  // Evening skyline
  rect(0, 0, 246, 276, vertical(0, 235, '#f38a74', '#ffc184', '#ffdea0', '#d77b77'))
  oval(103, 86, 33, 33, '#fff0b6')
  for (let i = 0; i < 30; i++)
    rect(rand() * 240, rand() * 98, 12 + rand() * 65, 1 + rand() * 3, '#ffebad66', 2)
  for (let k = 0; k < 3; k++) {
    for (let x = -10; x < 245; ) {
      const w = 14 + rand() * 34,
        y = 114 + 36 * k + rand() * 52
      const color = ['#dc7972', '#a05564', '#663f58'][k]
      rect(x, y, w, 255 - y, color)
      rect(x + 3, y - 5, 8, 6, color)
      line(x + 6, y - 25, x + 6, y, color, 1.5)
      for (let j = x + 4; j < x + w - 3; j += 7)
        for (let v = y + 6; v < 242; v += 10) if (rand() > 0.56) rect(j, v, 3, 5, '#ffd586a3')
      x += w
    }
  }
  for (const x of [24, 136, 238]) rect(x, 0, 8, 269, '#4b2e42')
  for (const y of [77, 184, 256]) rect(0, y, 246, 7, '#4b2e42')
  for (let i = 0; i < 5; i++) rect(0, i * 8, 244, 4, '#562e3fd9')
  rect(0, 260, 260, 9, '#f39868')
  rect(0, 269, 260, 19, '#61354a')
  for (let i = 0; i < 10; i++) path('M244 ' + i * 18 + 'l367 -128v8l-367 128Z', '#f8ad6f40')
  for (const x of [258, 264, 279, 287]) rect(x, 0, 5, 245, '#66394946')
  // Framed mountain print and small record sleeves
  function print(x, y, w, h, night) {
    rect(x + 6, y + 6, w, h, '#28172f65')
    rect(x, y, w, h, ink, 2)
    rect(x + 5, y + 5, w - 10, h - 10, '#f6c499')
    c.save()
    c.translate(x + 11, y + 11)
    c.scale((w - 22) / 100, (h - 22) / 100)
    rect(0, 0, 100, 100, vertical(0, 86, ...(night ? ['#252943', '#816183'] : ['#ce5254', '#ffb36d'])))
    oval(65, 48, 18, 19, night ? '#ffc66d' : '#ffe6a5')
    path('M0 70L28 45L60 68L79 55L100 70V100H0Z', '#804360')
    path('M0 86L20 72L38 80L84 63L100 68V100H0Z', '#392f4f')
    path('M0 93L32 83L64 90L100 74V100H0Z', ink)
    c.restore()
  }
  print(373, -44, 133, 128, false)
  print(522, -17, 91, 101, true)
  // Suspended lamp
  rect(748, 0, 3, 28, ink)
  oval(750, 54, 43, 8, '#ffbe75')
  oval(750, 54, 12, 12, '#fff2bd')
  path(
    'M705 54Q718 21 745 22L745 16H755V22Q780 22 795 54Z',
    grad(705, 0, 793, 0, '#b3624d', '#422938', '#211e32'),
  )
  const light = c.createRadialGradient(750, 61, 4, 750, 61, 130)
  light.addColorStop(0, '#ffad565c')
  light.addColorStop(1, '#ff984000')
  rect(618, 0, 263, 196, light)
  // Studio shelf
  rect(850, 0, 150, 320, ink)
  for (const y of [-14, 86, 185]) {
    rect(858, y, 142, 90, '#362537')
    rect(850, y + 88, 150, 8, '#854837')
    rect(850, y + 87, 150, 2, '#eb975e')
    let x = 862
    for (let i = 0; i < 13; i++) {
      const w = 3 + rand() * 9,
        h = 47 + rand() * 37
      rect(x, y + 87 - h, w, h, ['#ab5c49', '#d29664', '#575274', '#201d30', '#683647'][i % 5])
      rect(x + 1, y + 78, w - 2, 1, '#e9aa74')
      x += w + 1
    }
  }
  for (const [x, y] of [
    [916, 94],
    [877, 195],
  ]) {
    rect(x, y, 66, 79, '#181828', 4)
    rect(x + 4, y + 2, 59, 75, '#282439', 3)
    for (const [v, r] of [
      [16, 10],
      [50, 24],
    ]) {
      for (const [m, f] of [
        [1, '#141523'],
        [0.82, '#514052'],
        [0.72, '#1e1a2b'],
        [0.35, '#343041'],
      ])
        oval(x + 33, y + v, r * m, r * m, f)
    }
  }
  // Floorboards and woven rug
  rect(0, 285, 1000, 155, vertical(285, 440, '#72413d', '#b16543', '#683947'))
  for (let i = -9; i <= 9; i++) {
    const x = 460 + i * 64
    line(x, 285, x + i * 71, 440, '#452339', 2)
    line(x + 3, 285, x + i * 71 + 4, 440, '#e29b6370')
  }
  for (let i = 0; i < 350; i++) {
    const x = rand() * 1000,
      y = 285 + rand() * 145
    line(x, y, x + (x - 460) * rand() * 0.09, y + rand() * 12, '#542d384d')
  }
  path('M150 319H850L1000 440H0Z', '#392a41')
  for (let i = 0; i < 4; i++)
    path(
      'M' + (16 + i * 15) + ' 440L175 ' + (330 + i * 4) + 'H825L' + (984 - i * 15) + ' 440',
      null,
      i % 2 ? '#764453' : '#c27858',
      i % 2 ? 5 : 2,
    )
  for (let x = 90; x < 956; x += 42) path('M' + x + ' 423l21 -13l21 13l-21 13Z', null, '#b35e51', 3)
  // Broad leaves against the window
  function plant(x, y, scale) {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    for (let i = 0; i < 22; i++) {
      const dx = rand() * 170 - 85,
        dy = -92 - rand() * 156
      path('M0 -40Q' + dx * 0.32 + ' ' + dy + ' ' + dx + ' ' + dy, null, '#39333a', 2)
      c.save()
      c.translate(dx, dy)
      c.rotate(Math.atan2(-0.25 + rand(), Math.sign(dx)))
      path('M0 0Q23 -33 67 5Q39 0 24 6Q10 8 0 0', i % 3 ? '#24373a' : '#324f43')
      path('M0 0Q26 -22 67 5Q34 -9 0 0', '#697044')
      c.restore()
    }
    path('M-35 -68H35L26 -2Q0 6 -26 -2Z', grad(-35, 0, 35, 0, '#b95e43', '#743844', '#351f34'))
    rect(-38, -72, 76, 11, '#9c5245', 3)
    c.restore()
  }
  oval(84, 344, 80, 15, '#2c192f87')
  plant(80, 345, 0.94)
  // Sofa, piping, cushions
  oval(517, 332, 425, 41, '#100f20b0')
  for (const x of [177, 798]) path('M' + x + ' 309h29l-7 33h-19Z', '#201722')
  rect(152, 135, 700, 190, '#282332', 34)
  rect(155, 260, 690, 62, vertical(260, 322, '#494155', '#302d42', '#1f1b30'), 16)
  for (let i = 0; i < 3; i++) {
    const x = 182 + i * 213
    c.save()
    c.translate(x, 0)
    const d = 'M2 210Q-7 134 1 120 Q3 102 21 100 Q104 86 194 100 Q215 101 216 126 L222 215 Q210 238 10 228Z'
    path(d, grad(31, 93, 77, 224, '#93808a', '#60576a', '#474559', '#252236'), ink, 3)
    path('M0 142Q-1 102 17 103 Q126 90 202 105', null, '#fac49b9c', 3)
    path('M198 108Q211 113 210 135L214 205M9 121L10 192', null, '#302b429c', 2)
    for (let j = 0; j < 4; j++) {
      const u = 20 + rand() * 178
      path('M' + u + ' 105l-9 28l3 -20Z', '#36223940')
    }
    c.restore()
  }
  rect(162, 224, 681, 53, '#17182c', 22)
  for (let i = 0; i < 2; i++) {
    c.save()
    c.translate(189 + 315 * i, 0)
    path(
      'M0 259L24 226Q32 216 53 216H284Q301 216 310 234L316 260V276Q315 286 300 287H12Q1 287 0 275Z',
      vertical(215, 289, '#4f4353', '#807383', '#574f63', '#353047'),
      ink,
      2,
    )
    path('M5 262Q159 251 310 262', null, '#b29792', 1.8)
    path('M5 265Q159 255 310 265', null, '#483952', 2)
    c.restore()
  }
  for (const x of [133, 782]) {
    rect(x, 204, 88, 115, vertical(204, 319, '#a98d8c', '#58536c', '#37354e', '#282538'), 22)
    rect(x + 2, 193, 84, 46, vertical(192, 239, '#b6968a', '#75677a', '#514862'), 17)
    path('M' + (x + 2) + ' 217q0 -21 18 -21h46q15 0 18 18', null, '#ffc691b0', 2)
    path('M' + (x + 7) + ' 233v54q0 23 13 25h46q16 -3 16 -24v-52', null, '#282331', 2)
  }
  function pillow(x, y, w, h, a, colors) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(w / 140, h / 100)
    oval(5, 45, 81, 12, '#17152980')
    const d =
      'M-71 -51Q-33 -41 -9 -49Q20 -56 69 -49Q61 -24 70 5Q75 21 69 52Q45 43 23 49Q-6 57 -70 49Q-61 22 -71 0Q-77 -13 -71 -51Z'
    path(d, grad(-35, -52, 19, 58, ...colors), '#41283a', 2)
    path('M-68 -43Q-25 -39 -10 -46Q30 -53 62 -46M-66 -37Q-72 -11 -64 9', null, '#ffedc37a', 3)
    for (const m of [-1, 1]) {
      c.save()
      c.scale(m, m)
      path(
        'M-70 -49L-39 -24L-64 -39L-58 -22Z M64 -43L36 -25L60 -34L52 -13Z M-69 3L-37 9L-65 10Z',
        '#54334c38',
      )
      c.restore()
    }
    c.restore()
  }
  const linen = ['#fff4d6', '#fbd5ac', '#d5a08b', '#9d7168']
  pillow(262, 179, 114, 106, -0.29, ['#fcad6a', '#dc6b46', '#a23c3d', '#542d3b'])
  pillow(376, 184, 138, 96, 0.135, linen)
  pillow(612, 189, 158, 95, -0.13, ['#a6a5aa', '#898e9d', '#5c6177', '#44435b'])
  pillow(719, 198, 118, 111, 0.21, linen)
  pillow(462, 241, 162, 53, -0.065, linen)
  pillow(739, 250, 163, 54, -0.12, ['#fc9e62', '#cf644d', '#904652', '#59354a'])
  // Cut evening light
  for (let i = 0; i < 4; i++)
    path('M0 ' + (330 + i * 27) + 'l435 -200h28L0 ' + (340 + i * 27) + 'Z', '#ffc37415')
  // Foot blocks
  for (const x of [395, 610]) {
    c.save()
    c.translate(x, 365)
    oval(4, 15, 86, 27, '#0e102172')
    path('M-51 -22H51L73 20V30H-73V18Z', '#161626', '#090f1d', 3)
    path(
      'M-50 -25H50L73 17Q72 22 63 22H-66Q-74 20 -71 15Z',
      vertical(-25, 22, '#464558', '#242437'),
      '#817083',
      2,
    )
    for (let i = -17; i <= 14; i += 5) line(-49 - i * 0.38, i, 49 + i * 0.38, i, '#151628', 2)
    rect(-37, 24, 74, 3, '#db8151')
    c.restore()
  }
  const glow = c.createRadialGradient(102, 78, 1, 102, 78, 453)
  glow.addColorStop(0, '#ffb7444a')
  glow.addColorStop(1, '#ed784300')
  rect(0, 0, 580, 440, glow)
  const pixels = c.getImageData(0, 0, 2000, 880)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rand() - 0.5) * 13
    for (let j = 0; j < 3; j++) pixels.data[i + j] += n
  }
  c.putImageData(pixels, 0, 0)
  return canvas
}

export function paintScene(c, background, t) {
  c.save()
  c.scale(c.canvas.width / 1000, c.canvas.height / 440)
  c.drawImage(background, 0, 0, 1000, 440)
  motion(t).forEach(({ x, y, color }, i) => {
    c.save()
    c.translate(x, y)
    if (i < 2) {
      // First-person tapered maple sticks
      const a = Math.atan2(470 - y, (i ? 821 : 187) - x)
      c.rotate(a)
      const g = c.createLinearGradient(0, -8, 0, 8)
      ;['#764029', '#e79f5a', '#ffe3a0', '#b2683b', '#482b25'].forEach((s, i) => g.addColorStop(i / 4, s))
      c.shadowColor = '#100d1f88'
      c.shadowBlur = 6
      c.shadowOffsetY = 6
      c.fillStyle = g
      c.strokeStyle = '#412220'
      c.lineWidth = 1.2
      const p = new Path2D('M0 -3Q43 -3 74 -6L650 -11V11L74 6Q33 3 0 3Z')
      c.fill(p)
      c.stroke(p)
      c.shadowBlur = c.shadowOffsetY = 0
      for (let k = 0; k < 4; k++) {
        c.fillStyle = '#523023'
        c.fillRect(92 + k * 5, -5, 2, 10)
      }
      c.fillStyle = '#f6cd8e'
      c.beginPath()
      c.ellipse(0, 0, 10, 6, 0, 0, 7)
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, i < 2 ? 7.5 : 9, 0, 7)
    c.fillStyle = color
    c.fill()
    c.strokeStyle = '#141326'
    c.lineWidth = 1.6
    c.stroke()
    c.restore()
  })
  c.restore()
}
