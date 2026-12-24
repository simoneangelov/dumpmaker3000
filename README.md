# Dump Maker 3000

Android-first, local-first photo carousel planner. Originals never upload to a server. Built with React, TypeScript and Vite; IndexedDB stores originals, thumbnails and non-destructive slide settings.

## Run

Requires Node.js 22.12 or newer (`nvm use` reads `.nvmrc`).

```sh
npm install
npm run dev
```

Production / offline testing:

```sh
npm run build
npm run preview
```

`npm test` tests crop geometry. The production build includes an offline service worker and Android Web Share Target. Development intentionally does not install a service worker.

## Included

- Multiple dumps, a shared photo library, and an unassigned “maybe” pile.
- Multiple-image import; unsupported images report an error.
- Any number of photos per dump. Added photos go to the dump pool; ordering mode fills the posting order (what previews and exports use), which holds up to 20. Stable slide IDs, desktop drag ordering and mobile-accessible move buttons.
- A photo belongs to one dump at a time: photos another dump already has cannot be added again (maybe piles do not count).
- Move selected photos between dumps, individual replacement, cover/contain, crop positioning, adjustable white/black bars, and batch framing.
- 3:4, 4:5, square and landscape output; swipeable feed and profile-grid previews.
- Maximum-resolution, Instagram-size, or untouched-original exports; numbered folders, ZIP downloads and native file sharing where supported.
- Feedback contact-sheet JPEG, full ZIP backup/import, persistent-storage request.
- Install manifest, PNG icons, offline app shell and Android gallery share receiver.

## Install on Android

Host `dist/` on an HTTPS static host at the domain root. No database or server required. Open in Android Chrome, then choose **Install app / Add to Home screen** in the browser menu. Open the installed app at least once before sharing images from your gallery. The service worker intercepts the multipart `/share-target` request and saves files locally. A plain LAN HTTP address cannot enable these PWA features; localhost is allowed for desktop testing.

The host should serve unknown GET navigation routes as `index.html`. The POST share target is handled by the installed service worker, not by a server upload endpoint. PWA updates activate after old app tabs close.

## Privacy and limitations

- Browser storage is not a backup. Download backups regularly; clearing browser data or uninstalling may remove photos. A persistent-storage request is only a request, not a guarantee.
- Edited exports are JPEG re-encodes and are not lossless, and lose HDR; originals mode keeps exact source bytes. Very large image decoding and large ZIP backups can exceed mobile memory. HEIC support depends on browser decoding; video import is not supported.
- Instagram preview is approximate. Choose the matching aspect ratio during posting, and check order. Instagram UI, compression and account-specific behavior can change. Mixed-format behavior is deliberately not promised.
- Native sharing may not offer Instagram or preserve order on every phone. Numbered downloads provide a fallback.
- Contact sheets and encrypted review links with comments and suggested orders are implemented. Real review links require the Vercel setup below; local preview uses temporary in-memory storage.
- Fonts load from Google Fonts when online, with local fallback fonts offline. No photo analytics or uploads.

## Research

[Chrome's Web Share Target documentation](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target) documents the installed PWA file-sharing flow. [Instagram photo resolution help](https://help.instagram.com/1631821640426723/) is the canonical reference for posting limits, but it was not accessible to the research tool during implementation. The app avoids promising exact parity with Instagram's evolving composer.

## December workflow update

The app now includes an All photos view, a per-dump dump pool, posting order and maybe pile, one expandable stack per dump in All photos, optional grouping of similar shots (difference hash + mean RGB), 2–4-photo comparison, tap-to-insert slots, touch drag handles, bulk copy/move, target counts, arbitrary locked positions, shuffle, session undo/redo for local changes (server revocation is irreversible), named versions and numbered order entry. Locks constrain shuffle and manual reordering; explicit version restoration restores that saved state.

Previews include swipe, strip, contact sheet, profile, contextual feed, slideshow, version comparison and light/dark backgrounds. Profile previews use an optional locally stored screenshot: manually select the vertical extent of a three-column, three-row grid. Cover tryouts use lineup and bench photos. No Instagram API or account access is needed. Existing feed neighbors are placeholders.

Visual edits include light/tone/color controls, average-RGB color matching, grain, horizontal sharpening, vignette, rotation, flips, straightening, solid/custom/average-color/blurred borders, and date stamps with custom or EXIF dates. Four stamp styles, color, formats, optional time and glow are supported. Caption notes are private planning text; they are not embedded in photos or automatically transferred to Instagram. Hold the original button for an unedited comparison. Everything runs locally, with no AI provider.

Maximum export uses the native pixel scale after rotation, crop and border placement, avoiding artificial upscaling; Instagram export renders at 1080px. Completely unchanged same-shape slides retain original bytes in maximum mode. Originals mode always returns exact source bytes and ignores edits. In maximum mode edited images are 100%-quality JPEGs, rendered in Display P3 when the original has a wide-gamut color profile; Instagram size is 98% quality in sRGB. Both keep the original's EXIF (capture date, location, camera) with the orientation reset and the thumbnail removed. They are not lossless or HDR-preserving. Outputs above 67MP (8192 × 8192) or 16384px per side, or that this device has no memory for, are saved smaller and listed in the export panel. ZIP exports contain a dedicated dump folder, and direct device-folder saving is feature-detected. Android gallery indexing/order is not guaranteed.

Music discovery uses `/api/music` to query iTunes search and Apple's country top-song feeds. Shortlists store up to five song metadata records per dump. Listening opens Apple; no Apple preview audio is cached, downloaded, or synchronized with slideshow/video. Apple charts are not Instagram trends. Video export is not included; numbered contact sheets and browser review links are the lightweight feedback options.

## Vercel hosting and real review links

Production is live at https://dumpmaker3000.vercel.app with a connected private Vercel Blob store. No Supabase or Cloudflare account is required. The initial deployment and live encrypted review create/read/comment/revoke flow were verified on December 10, 2026.

The owner sharing key is kept locally in the gitignored `.vercel/sharing-key.txt`; the server copy is a sensitive Vercel environment variable. Keep this key private. The steps below describe how to recreate the deployment.

1. Import the GitHub repository in Vercel. Use Node 22+, build command `npm run build`, output `dist`. The included `vercel.json` configures this.
2. Create a **private** Vercel Blob store and connect it to the project. Vercel sets `BLOB_READ_WRITE_TOKEN`. Never use a `VITE_` prefix for this server secret.
3. Add a long random `SHARE_UPLOAD_TOKEN` environment variable. This is the site owner's sharing key: enter it in the app's Get feedback panel to create a link. It is kept only in React memory. Friends do not need the key or an account.
4. Add a long random `CRON_SECRET`. The included daily cleanup job deletes expired review data. Blob objects also have expiration TTLs. Redeploy after adding environment variables.
5. Create a review and test its complete URL from a separate browser/phone. Deployment protection must permit friends to access the production site.

Reviews render 720px JPEG previews at 80% quality, encrypt the entire snapshot with AES-GCM in the browser, and upload ciphertext. The decryption key is in the URL fragment; it is never submitted to the review API. The link itself is a bearer capability: anyone you send it to can see the previews. Comments and orders are encrypted with the same key. Originals and private slide notes are excluded. The owner holds a separate random management token in local storage/backup data. Review links expire after seven days; revocation deletes their stored objects. Expiration blocks access immediately; physical cleanup runs daily and storage TTLs provide a fallback.

The personal MVP limits each encrypted snapshot to ~3.4MB, each review to 30 suggestions, and the store to 50 snapshots. These help bound usage but are not a guarantee against abuse or a strict billing cap; monitor Vercel usage. Shared-link holders may send suggestions, and some rate/quantity limits are best-effort under concurrent requests. Public multi-user publishing would need proper creator authentication and stronger distributed rate limiting. Free Hobby/Blob allowances and non-commercial-use terms apply.

`npm run dev` and `npm run preview` include local API middleware. Local reviews use **in-memory test storage**, with the test upload key `local-preview`; they disappear when the server restarts. These links are not reachable by friends over the internet. Local mode is visibly labeled. Production `/api/reviews` refuses creation until storage and the upload key are configured.

## Verification

`npm test` covers crop geometry, arbitrary locked-slot preservation, order validation, deletion-reference cleanup, similarity filtering, upload authorization, private owner access, revocation, expiry and request bounds. Browser checks cover mobile creation, editing/date stamps, music shortlisting, multiple preview modes, separate-session friend feedback, export dimensions and backups. The live Vercel Blob flow has also been verified. Android OS folder/gallery integration still needs a real-device check.
