import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const model = await readFile('site/models/pose.task')
if (
  createHash('sha256').update(model).digest('hex') !==
  '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'
)
  throw Error('Unexpected pose model')
await rm('dist', { recursive: true, force: true })
await cp('site', 'dist', { recursive: true })
await mkdir('dist/vendor')
for (const file of ['vision_bundle.mjs', 'wasm']) {
  await cp('node_modules/@mediapipe/tasks-vision/' + file, 'dist/vendor/' + file, { recursive: true })
}
await cp('licenses/Apache-2.0.txt', 'dist/vendor/Apache-2.0.txt')
for (const [name, weights] of Object.entries({
  'space-grotesk': [500, 700],
  'ibm-plex-mono': [500, 600],
  unbounded: [900],
})) {
  const root = 'node_modules/@fontsource/' + name
  await cp(root + '/LICENSE', 'dist/vendor/' + name + '.txt')
  for (const weight of weights)
    await cp(
      root + '/files/' + name + '-latin-' + weight + '-normal.woff2',
      'dist/vendor/' + name + weight + '.woff2',
    )
}

// The Emscripten stderr fallback reports even successful XNNPACK startup
// as a browser error. Route that single informational line at its own level.
for (const suffix of ['', '_nosimd']) {
  const file = 'dist/vendor/wasm/vision_wasm' + suffix + '_internal.js'
  const js = await readFile(file, 'utf8')
  const fallback = 'Module["printErr"]||console.error.bind(console)'
  if (!js.includes(fallback)) throw Error('Review changed MediaPipe logging')
  const emit =
    'Module["printErr"]||(line=>line==="INFO: Created TensorFlow Lite XNNPACK delegate for CPU."?console.info(line):console.error(line))'
  await writeFile(
    file,
    '// Modified for Couch Drum Kit: route XNNPACK startup INFO to console.info.\n' +
      js.replace(fallback, emit),
  )
}
