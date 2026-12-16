# SwingSight Web — Privacy (draft)

> **Status: draft for pre-launch review.** The contact below is a
> randomized placeholder (`privacy@swingsight.example`) chosen
> 2026-12-16 — replace with a real monitored contact before any public
> launch, and re-check every statement against the shipped build.

## In one paragraph

SwingSight Web analyses your swing video **in your browser, on your
device**. Your videos are never uploaded to a server. There are no
accounts, no advertising trackers, and no analytics in the app today.
Sessions you choose to save live only in your browser's local storage
(IndexedDB) on that device — export them if you want a backup, because
clearing browser data deletes them.

## What happens to your video

- **Uploads:** a video file you pick stays on your device. Pose
  detection samples its frames locally; the file is stored only if/when
  the resulting session is saved, and only in this browser's IndexedDB.
- **Webcam:** frames are processed locally when you grant camera
  permission. Nothing is streamed anywhere.
- **Coach:** swing coaching is computed by a local rule engine in the
  browser. No video, metrics, or other data is sent to an AI service.

## What we can see (network requests when you load the app)

Loading the app fetches static assets from content-delivery networks —
the web fonts, and the MediaPipe pose-detection runtime/model
(pinned versions). Those providers can see ordinary connection data
(e.g. your IP address and the time of the fetch), as with any website
asset. The app's own server serves the app shell and a health check;
it receives no video, pose, or swing data.

## Your data, your controls

- **Export:** per-session JSON and all-session CSV export exist so you
  own a portable copy (also the migration path between devices).
- **Delete:** delete individual sessions, or clear browser site data,
  to remove everything this app has stored on the device.
- **No account to delete:** because there is no account and no server
  copy, there is nothing held server-side to erase.

## Children, ads, sale of data

SwingSight is not directed at children, carries no advertising, and
does not sell personal data. If analytics, accounts/sync, or an
optional cloud coach are ever added, this page must be updated and the
change disclosed **before** those features ship — they are planned
only as explicit opt-ins, never silently enabled.

## Contact

Placeholder (replace before public launch):
**privacy@swingsight.example**
