# SwingSight Web — L1 validation corpus manifest

Real-video clips used to validate pose/phase/preflight/performance behaviour
(PLAN L1). Video files themselves are **not committed** — they live in the
gitignored `validation-videos/` directory and are fetched reproducibly with:

```bash
node scripts/fetch-corpus.mjs   # requires ffmpeg; writes ./validation-videos/
VIDEO_DIR=./validation-videos node scripts/validate-videos.mjs
```

## Clips (7)

| ID | File | Source | Creator / licence | Trim | Framing class (visually inspected) |
|---|---|---|---|---|---|
| suvichaya | `suvichaya-trim.mp4` | Wikimedia Commons, *Suvichaya Vinijchaitham Golf Swing Slow Mo 2026* | Hut2, CC0 | 30–44s of source, 720×1280 H.264 | Portrait, golfer large in frame (anchor, Dec 2026 protocol) |
| kanagawa | `kanagawa.webm` | Wikimedia Commons, *Golf swing practice – Kanagawa – slow motion – 2023 June 13* | Nesnad, CC BY 4.0 | none (as downloaded) | Elevated rear, golfer ~25% of frame height (anchor) |
| man-practice | `man-practice.webm` | Wikimedia Commons, *Manpracticinggolfswing-slowmotion-2021-3-24* | Nesnad, CC BY 4.0 | none | Wide shot, golfer ~15% of frame height (anchor; small-subject / preflight class) |
| px-senior | `px-senior.mp4` | Pexels video 37030686 | Gentayangan (Pexels licence) | 9–18s, ≤1280 box H.264 | Portrait DTL, full body ~45% of frame |
| px-young-cloudy | `px-young-cloudy.mp4` | Pexels video 34883764 | Gentayangan (Pexels licence) | 5–13s, ≤1280 box H.264 | Portrait DTL, full body ~45% of frame, overcast |
| px-man-6541842 | `px-man-6541842.mp4` | Pexels video 6541842 | Kampus Production (Pexels licence) | 0–8s, ≤1280 box H.264 | Portrait low rear, golfer large (~80%) |
| px-man-14980434 | `px-man-14980434.mp4` | Pexels video 14980434 | Victor Jung (Pexels licence) | 2–9s, ≤1280 box H.264 | Portrait, golfer ~35% of frame, course wide |

Pexels licence: free to use; attribution appreciated but not required.
Creator names are recorded here and in `scripts/fetch-corpus.mjs` regardless.

## Rejected candidates (inspected 2026-12-16, not used)

| Candidate | Reason |
|---|---|
| Commons *DIRK OOSTERVEER … PGM4011567.webm* | Archival B&W film with many cuts/close-ups (legs, ball-watching, trick shots); no clean single-swing segment |
| Commons *Diego Garcia Long Drive Challenge (957829).webm* | News B-roll (bags, legs, walking groups); no full-body swing in sampled frames |
| Pexels 6573534 (woman, driving range) | Tight torso/head close-ups at 25%/50% — no full-body segment |
| Pexels 6573456 (elderly man) | Legs-only close-ups at 25%/50% |
| Pexels 6573474 (boy), 6541675 (perfect swing) | Head-and-shoulders cinematic close-ups throughout |

## Gate definition (PLAN L1, decision D6)

- Subject-found denominator: clips with pose detectionRate ≥50%.
- Exit: tempo reported (not gated) on ≥80% of subject-found clips, median
  analysis wall time <15s for a ~14s clip class on the test machine,
  preflight flags the small-subject class before full analysis.
- Corpus-first measured on the restructured (rVFC + Worker) pipeline;
  the 3 anchor clips provide the before/after comparison against
  `docs/VALIDATION-2026-12-15.md` and the detector-v1 re-run (2026-12-16).
  A pre-restructure baseline over the 4 new clips was deliberately not
  run (seek-loop cost ~1min/clip would have been spent re-measuring a
  path being replaced; spike numbers are recorded in the L1 report).
