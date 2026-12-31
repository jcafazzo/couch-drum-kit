# Couch Drum Kit

Turn a sofa, two sticks and two foot pads into a nine-zone metal drum kit. Inspired by [Jav (@javpixel_art), December 29, 2026](https://x.com/javpixel_art/status/2138019181140320747). This independent browser implementation uses original artwork and synthesized sounds. No footage, frames, audio or source code from the reference are included.

![Animated demo running in Chromium](docs/screenshots/desktop-demo.png)

## Run locally

Use a recent Node.js, npm and Python 3. From this directory run

```sh
npm ci
npm run build
npm start
```

Visit [localhost on port 4173](http://127.0.0.1:4173). For other hosts serve **dist/** over HTTPS with JavaScript and WebAssembly MIME types. The build copies pinned fonts, MediaPipe and its model locally. There is no backend, telemetry or runtime CDN dependency. Opening index.html directly from disk won't run the worklet.

- **Run demo** plays a 10.9-second, 64-strike exercise through the real tape tracker, onset detector, fusion and synth. No camera or mic needed. The preview waveform illustrates the pattern. During playback the right half shows upcoming demo events. The left half shows matched hits with illustrative decays, not an audio recording. The live timeline leaves the future empty.
- **Start live** requests camera and microphone together. Use headphones, since drum playback through speakers can retrigger the mic. Stop closes audio and releases the media tracks. A stopped take retains session statistics until the next take or reload.
- **Tracking** selects a live input method. Start with Color markers. Use saturated green and magenta tape on the stick tips, cyan on the left toe and deep blue on the right. Each patch should span several camera pixels. Avoid similar colors in clothing and furniture. For plain sticks select MediaPipe pose and keep one person's head, arms, feet and cushions visible. The stick estimate extends from the wrist along a blend of hand and forearm directions. The foot estimate combines toe, heel and ankle.
- **Calibrate** while live so you can see your actual camera framing. Place the first two zones over foot pads and the other seven over cushions. Pick a zone on the map or in the menu. Drag the interior to move it, drag white handles to reshape it, or choose Redraw, tap corners around the perimeter and Finish. Avoid crossing edges and overlapping pads. Sound changes the voice without changing the limb type or statistics row. Save keeps the layout in this browser's localStorage. Reset all followed by Save restores defaults. Cancel discards edits. Calibration suspends detection. The demo temporarily uses its own defaults.
- **Setup** adjusts sensitivity, pose reach and video timing. Use a side angle that shows clear downward motion. Increase sensitivity for soft impacts. Adjust reach until the dots follow the tips. Positive offset samples later video and can add latency. Negative offset favors earlier video. Move in 5 ms steps. Check the trails and Debug when tweaking.
- **Debug** plots the input envelope, adaptive threshold and detected onsets over three seconds. It reports the latest match or rejection. Processing measures elapsed audio-clock time from detected onset to scheduling, including the wait for a camera frame. Device est. adds available browser base, output and mic latency estimates. Missing values may make the estimate incomplete. Neither measures physical stick-to-ear delay.
- **Practice** counts hits per zone and summarizes the mean and standard deviation of consecutive onset intervals. Rests and intentional rhythm changes count. This is a musical practice aid only. No camera or mic recordings are saved or uploaded.

## How it works

The demo generates a moving 30 fps couch scene with two sticks, two pedal markers, small position jitter, occasional occlusion, overlapping motion and alternating kicks. A separate low-noise impulse buffer goes to the AudioWorklet. The worklet outputs silence and the drum bus never feeds the detector. The ground-truth score drives the input simulation and timeline only. A scheduled voice always requires a matched onset.

The worklet measures energy in roughly 2 ms windows, with a moving floor, attack comparison, 37 ms lockout and a short peak measurement. Frame indices and camera timestamps are mapped to the audio clock. Live uses video capture time when supplied, presentation time or callback time otherwise. A short bounded wait allows for camera delivery and pose inference. A failed match can retry with up to 14 ms of subsequent evidence. The original sample-based event time is preserved. See [ARENA.md](ARENA.md) for the segmented descent fit, gap checks, scoring and tradeoffs.

Each voice has three locally synthesized layers, velocity filtering and gain. Pitch envelopes and short noise attacks drive the drums. Inharmonic partials and filtered noise drive the cymbals. Up to 48 overlapping voices feed a peak compressor and bounded soft clipper. MIDI velocity is a 1–127 intensity scale. No MIDI device is needed.

## Verify

```sh
npm test
# Once if Chromium isn't installed for Playwright
npx playwright install chromium
npm run verify
```

Verification builds a clean dist, serves it on an ephemeral loopback port and closes the server and Chromium on exit. See [results](verify-results.json), [screenshots](docs/screenshots/) and [visual comparison](COMPARISON.md). The browser exposes a detached read-only snapshot at `window.couchDrums` with onsets, hits, scheduled sounds, peak output, ground truth, rejections, frames, calibration, timing and errors.

## Limits

One onset selects at most one zone. Simultaneous impacts, weak taps, camera blur, low frame rates, hidden feet, marker color shifts, similar backgrounds and unrelated sounds during a real descent can cause misses or false hits. Pose estimates the stick direction indirectly and may struggle with seated posture. Inference runs on the main thread and may lag on slower devices. Try tape mode if pose loading or performance is poor. The synthetic tests establish software behavior only. Physical-camera accuracy, room acoustics, real phone performance and perceived audio latency still need playing tests.

## Sources and licenses

- All drum layers and demo impulses are synthesized by this project. No third-party audio samples or songs are used. The room and instruments are drawn in Canvas and SVG.
- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) and Google's [Pose Landmarker Lite](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) use [Apache 2.0](licenses/Apache-2.0.txt). See the [BlazePose GHUM model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf) and [pinned model bundle](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task). The build checks the model SHA-256 and labels a change to the WASM loader that routes the XNNPACK startup message to console.info. Other stderr lines remain errors.
- Unbounded, Space Grotesk and IBM Plex Mono are bundled via Fontsource under SIL Open Font License 1.1. The build includes each license in dist/vendor.
