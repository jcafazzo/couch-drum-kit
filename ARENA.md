# Arena · contact fusion

The orchestrator supplied a completed scoped pstack Arena. I read both modules, test suites, rationales, the shared prompt and the read-only Claude Code verdict. No new competition or agents ran during integration.

## Frame, candidates and pick

Both independent Codex candidates received the same normalized polygon and timestamp contract in separate external directories. The contest covered motion-to-onset fusion only. Both used the **same model** and converged on segmented trajectories. This differs from a full multi-model Arena or a comparison against a containment baseline. Claude provided a cross-vendor judgment by reading the code and logs. The judge did not run tests.

| Original candidate | A fixtures | B fixtures | Combined | Assignment | Rebound / jitter / gaps | Rejection | Timing / velocity | Maintainability | Judge |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 13/13 | 9/14 | 22/27 | 4 | 3 | 3 | 4 | 3 | 17/25 |
| B | 5/13 | 14/14 | 19/27 | 3 | 3 | 2 | 4 | 4 | 16/25 |

These are the supplied cross-test totals and Claude scores (five criteria out of five each). Some differences reflect policy on energy, saturation and rejection text. Both approaches fit a confidence-weighted descent in a 100 ms history, rank observed and projected positions by polygon distance and motion, separate feet from sticks, and let one onset select one winner. Neither waits inside the core for a future frame.

I agree with the judge and orchestrator on A. Its zone-aware rearming preserves descending fills while suppressing repeated cushion travel. It dates a held landing by first contact and catches isolated spikes. B's simpler decomposition and explicit polygon validation were strengths. B can consume evidence on rejected noise, miss descending fills and accept a stationary spike. A initially missed fast pedal alternation and could bridge an occlusion or reuse another tip's old motion.

## Graft and verification

- Adopted B's segmented excess travel before trimming the landing. Tightened the small-stroke limit to 33% of travel and adapted B's corroborating lift check for tiny single-interval dips at high frame rates. Kept A's parked spike veto.
- Split history after gaps over 70 ms. Require contact strictly newer than the last **accepted** hit across all tips. Rejected sounds leave evidence intact.
- Reject malformed or zero-area polygons at calibration. Keep A's energy curve and logarithmic speed term, reaching full speed contribution at twice the limb scale. The worklet owns the noise floor.
- Retained both suites under tests/. B's alternating loop is split into six tests, and its weak-energy assertion uses invalid energy instead (zero is a valid normalized level in A). Aligned its stale-reason text with A.

All 32 resulting candidate-derived tests passed with `npm test`, including 384 alternating strokes at 30/60/100 fps, all nine pads, rebound, held tips, jitter, stale and delayed captures, confidence, kind separation, concavity, duplicates and noise. A's seeded idle/press check measured **18/1000 false positives and 961/1000 detections** versus A's original 19 and 979. Tighter rejection sacrifices some light presses. These synthetic fixtures do not measure real camera accuracy or end-to-end latency. Browser results are separate in verify-results.json.

Browser testing exposed a competing diagonal motion through the rack tom during a direct floor-tom hit. I extended the final fit to 68 ms to include a third 30 fps observation and added a modest penalty for lateral travel. This changed the seeded press result from 962 to 961. A marker occluded for a single frame also motivated a bounded retry in the audio/video adapter, outside the synchronous core. The final six additional unit tests cover competing motion, invalid calibration, the two trackers, adaptive threshold and sample timing. See tests/integration.test.mjs.
