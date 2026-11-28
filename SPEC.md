# Taswir — Build Prompt & Product Specification

A single, complete AI build prompt for Taswir: a web app that connects to Google Photos, scans a user's entire camera roll, and sorts it — deleting the junk (screenshots, random documents, blurry shots, duplicates), grouping the keepers (trips, people, events, memes), and doing all of it inside a fast, colorful, Gen Z / Gen Alpha-native interface.

## 1. The One-Paragraph Pitch

Build a web application called Taswir (from تصویر / तस्वीर — "picture" or "image" in Urdu, Hindi, and Persian). Taswir connects to a user's Google Photos account and does what Google Photos itself has never done well: finds the garbage in a camera roll (screenshots, random document photos, blurry shots, duplicates), lets the user sort it fast with a swipeable Tinder-style interface, and automatically groups the keepers into smart albums — trips, people, events, memes, receipts. Every part of the product — copy, color, motion, sound — is built for a generation that grew up swiping, not filing.

## 2. The Problem Taswir Solves

Google Photos libraries balloon into chaos by accident: thousands of screenshots nobody meant to keep, duplicate bursts from accidental multi-taps, blurry throwaway shots, random photos of receipts and whiteboards and ID cards mixed in with real memories, and zero built-in tool to rapidly triage any of it. Google Photos' own "cleanup" suggestions are shallow (mostly just blurry/duplicate flags), slow to load, and visually generic. There is no fast swipe-to-decide flow, no real auto-categorization of screenshots vs. documents vs. photos, and sharing an album with friends so they can add their own photos into a shared, well-organized space is clunky. Taswir exists to fix all of that in one sitting, and to make the chore of cleaning up a camera roll feel more like a game than a task.

## 3. Who Taswir Is For

Primary users are Gen Z (born roughly 1997–2012) and older Gen Alpha plus the parents managing shared family libraries on their behalf. Design assumptions:

* Mobile-first, but the web app must work great on desktop too (many people will do a big cleanup session on a laptop with a bigger screen).
* Users expect swipe gestures, instant feedback, animation, and personality in copy — not an enterprise dashboard.
* Users are used to TikTok/Instagram-grade polish and will bounce immediately from anything that feels like a generic SaaS admin panel.
* Users care about privacy but express that care informally ("wait is this reading all my pics tho") — so trust-building copy and transparent permission screens matter as much as the actual privacy engineering.

## 4. Read This Before Writing Any Code: The Google Photos API Constraint

This is the single most important technical fact in this entire brief, and it changes how the "connect and scan everything" feature must be built. On March 31, 2025, Google shut down the old Google Photos Library API scopes that used to let third-party apps freely list, read, or bulk-scan a user's whole library and read/manage shared albums. The scopes `photoslibrary.readonly`, `photoslibrary.sharing`, and `photoslibrary` are gone entirely. You cannot build a background job that silently scans someone's whole Google Photos library the old-fashioned way — that approach is dead and any AI model that tries to generate code against those scopes is working from outdated training data. Design around the real, current system instead:

* Primary live-connect flow — Google Photos Picker API. The only sanctioned way to read a user's existing photos today is the Picker API, authorized with the scope `https://www.googleapis.com/auth/photospicker.mediaitems.readonly`. Your app opens a picker session; the user is redirected to Google's own picker UI (you don't control its look); they manually select the items or albums they want to share; your app can then read just those selected items for a limited session window. There is no API call that lists "all albums" or filters freely by date/content from your own backend — the browsing happens inside Google's picker, not yours. Build the onboarding flow to guide users through repeated picker sessions for big libraries ("Pick your next 1,000 — you've got this 💪"), with a running progress bar across sessions.
* Secondary flow — Google Takeout bulk import (this is how you honestly deliver "scan everything"). Google Takeout still allows a full, unrestricted export of a user's entire Photos library as ZIP files, complete with EXIF data and Google's own per-photo metadata JSON sidecars. Build a polished drag-and-drop Takeout import flow (accept multiple ZIP parts, unzip server-side or in a Web Worker, parse the metadata JSON, ingest everything) and treat this as the real answer to "scan my whole library," not a fallback. Make the progress UI for this feel as alive as the live-connect flow — a counter chewing through thousands of files, not a dead spinner.
* No API access to someone else's shared album by link. The scope that used to allow reading another user's shared Google Photos album (`photoslibrary.sharing`) is also gone. "Send them the album link and they can add photos" cannot mean reading a raw Google Photos share URL anymore. Build Taswir's own link-sharing system instead (full spec in section 5.9) — once photos are inside Taswir (via Picker or Takeout), generate a Taswir-hosted shareable link that other people open, view, react to, and add their own photos into, under permissions Taswir fully controls. This ends up strictly better than what it replaces.
* Writing back to Google Photos. The write-side scopes (`photoslibrary.appendonly` to upload new items, `photoslibrary.edit.appcreateddata` to edit items/albums) still work, but only for content the authenticated app itself created. Do not promise "delete this photo directly from Google Photos through Taswir" — there is no current scope for a third-party app to delete a user's existing Google Photos items. Instead, Taswir's "delete" action moves the item into Taswir's own trash (see 5.10) and gives the user a single tap that deep-links straight to that item inside the real Google Photos app/site, so they finish the deletion there in one more tap. Make that hand-off feel like a victory lap, not a chore — a short celebratory animation, not a dead-end redirect.

## 5. Core Features — Build All Of These

### 5.1 Smart Connect & Import

Google OAuth sign-in, then a single friendly screen offering two import paths side by side: "Quick Connect" (Picker API, good for a first taste or smaller libraries) and "Full Vault Import" (Google Takeout ZIP upload, good for "scan literally everything"). Explain in plain, non-corporate language what each does and why Taswir needs it. Let users run both — Takeout for the full historical dump, Picker sessions afterward for anything new.

### 5.2 The Scan Engine

Every imported item runs through an analysis pipeline that tags it automatically:

* Screenshot detector: filename pattern match (e.g. `Screenshot_`, `screenshot-`), resolution matching common device-screen dimensions (1080×2400, 1170×2532, 1440×3200, etc.), and absence of camera/lens EXIF data. Any two of these signals together is enough to flag "Screenshot."
* Document / receipt detector: run OCR (Tesseract.js — free, runs client-side or server-side) on every image; if detected text covers a large share of the frame and the palette is low-saturation / high-contrast (dark text on a light background, or vice versa), tag it "Document." Sub-tag common types (receipt, ID/card, whiteboard, screenshot-of-text) using simple keyword and layout heuristics on the OCR output.
* Blur / bad-shot detector: compute Laplacian variance (via OpenCV.js, free) on each image; below a tunable threshold, tag "Blurry." Separately flag extreme over/under-exposure using a histogram check.
* Exact & near-duplicate detector: SHA-256 file hash for exact duplicates; perceptual hash (pHash, via the free `blockhash-core` JS library) with Hamming-distance clustering for near-duplicates (burst shots, screenshots retaken, slightly cropped re-saves).
* Face & people clustering: `face-api.js` (free, runs in-browser or in Node) for face detection and embeddings, clustered with a simple DBSCAN pass to group photos of the same person without ever sending face data to a third-party vendor by default — make this "your faces never leave our pipeline" promise an actual marketing point in the UI copy.
* Event & trip clustering: group photos into "moments" using a time-gap + geo-distance rule (e.g. items within 48 hours and 50km of each other belong to the same moment), then reverse-geocode the EXIF GPS coordinates with the free OpenStreetMap Nominatim API to generate a human label ("Goa Trip, Dec 2024") instead of a raw date range. Show scan progress live with a chunky animated counter ("6,214 / 18,900 photos sorted into shape 🪄") — never a plain percentage bar with no personality.

### 5.3 Swipe-to-Sort Declutter Mode

A full-screen card stack, one photo at a time, with gesture controls modeled on dating-app swiping: swipe left = trash, swipe right = keep, swipe up = assign to a smart album or spin up a new album on the spot, swipe down = "decide later" (sends it to a holding queue instead of forcing a decision). Mirror every gesture with large on-screen buttons and full keyboard shortcuts (arrow keys) for desktop/trackpad users. Include a "Speed Round" timed mode for gamified bulk sessions, and a running live counter of estimated storage reclaimed (in MB/GB) as the user swipes, updating in real time with a satisfying little number-tick animation.

### 5.4 Auto-Generated Smart Albums

Once the scan engine runs, auto-populate albums the user never had to create: Screenshots, Documents & Receipts, Blurry Shots, Duplicates, People (one album per detected face cluster, with an easy rename/merge/"not the same person" correction flow), Trips & Events (auto-named and auto-dated), and a catch-all "Everything Else" for anything unsorted. Every auto-album is fully editable — nothing is locked to the algorithm's guess.

### 5.5 Duplicate & Near-Duplicate Finder

A dedicated review screen groups each duplicate cluster side by side, pre-selects every copy except the sharpest/highest-resolution one, and lets the user confirm or override the pick with one tap per cluster, then bulk-trash the rest.

### 5.6 Blur & Bad-Shot Detector

A dedicated review screen for everything the engine flagged as blurry or badly exposed, same side-by-side-compare-and-confirm pattern as duplicates, so users never have to hunt for these individually.

### 5.7 Face & People Grouping

A "People" tab shows one tile per detected face cluster. Tapping a tile opens every photo of that person for quick naming, merging two clusters that are actually the same person, or splitting a cluster that merged two different people.

### 5.8 Trip & Event Timeline

A horizontally scrollable timeline of auto-detected "moments," each with its generated location/date label, a cover photo, and a one-tap "turn into highlight reel" action (see 5.11).

### 5.9 Taswir Shared Albums — The Better Google Photos Sharing

Generate a Taswir-hosted link (public, or invite-only with an email allow-list) for any album. People who open the link can view the album, react with emoji, comment, and — if the owner allows it — upload their own photos straight into that shared album, no Google account linking required on their end. Updates sync live over WebSockets so everyone sees new additions immediately. Owners can set a link expiry date and an optional password. This is entirely Taswir's own system (not a wrapper around Google's sharing, which is no longer accessible via API) and should be pitched in the UI as a genuine upgrade over what Google Photos offers.

### 5.10 Safe-Delete, Trash & Undo

Nothing is ever destroyed on the first swipe. "Trashed" items move into a Taswir-level trash with a 30-day undo window (mirroring the safety net Google Photos itself uses) and a clearly labeled "X items trashed, tap to review or undo" summary bar. When the user is ready to actually free up Google storage, give them a single "Finish cleanup" screen that deep-links each trashed item into the real Google Photos app for final deletion there, batched as efficiently as the Google UI allows, with a satisfying completion animation at the end.

### 5.11 Memories & Recap Feed

An auto-generated, scrollable "For You" feed: "On this day" cards, auto-cut highlight reels per trip/event (best shots chosen by sharpness + face-smile confidence + in-app reactions, stitched into a 15–30 second slideshow set to a properly licensed royalty-free track, never a copyrighted song), and shareable, story-ready export cards sized for Instagram/Snapchat/TikTok stories.

### 5.12 Gamified Progress

An XP bar and streak counter for decluttering sessions, a running "storage reclaimed" total shown as a satisfying filling-jar animation, confetti bursts at milestones ("1,000 photos sorted!"), and a toggleable, non-annoying sound-effect pack for swipes/deletes (default off, one tap to turn on — never force sound on page load).

## 6. Design Direction & Brand Identity

### 6.1 Name, Tone & Voice

Lean into the name's meaning ("picture/image" across Urdu/Hindi/Persian) as a point of identity rather than hiding it — a one-line explainer of the name belongs on the landing page. Copy voice throughout: warm, funny, a little chaotic in a good way, never corporate. Empty states and loading states are where this voice should shine hardest ("Nothing here yet 👀", "Hunting down your screenshots…").

### 6.2 Color System

Dark mode as the default (light mode available, not the default): background `#12101C`; primary gradient from `#FF6EC7` (hot pink) to `#7C5CFC` (electric violet) for primary buttons and key accents; secondary accent `#00E5A0` (mint/aqua) for success and "kept" states; warm accent `#FFD166` (sunshine yellow) for highlights, badges, and streak counters; delete/destructive accent `#FF5C72` (soft coral-red — firm but never harsh); primary text `#F5F0FF` on dark backgrounds, `#1A1625` on light surfaces. Light-mode background: `#FFF8F0` (warm cream).

### 6.3 Typography

Display/headline font: Clash Display or Cabinet Grotesk (both free via Fontshare) — bold, rounded, playful. Body/UI font: General Sans or Inter (both free) for readability at small sizes. Pair a loud display weight on headlines with a calm, legible body weight everywhere else — never use the display font for paragraph text.

### 6.4 UI Style

Glassmorphism cards (soft blur + translucency) over a subtly animated gradient-blob background; large border radii (20–28px) everywhere; a bento-grid layout for the main dashboard (mixed-size tiles for stats, smart albums, and the recap feed); organic blob shapes as decorative background elements rather than straight-line panels; generous whitespace despite the density of photo content, so the UI never feels cluttered even while it's helping declutter photos.

### 6.5 Motion & Micro-Interactions

Framer Motion (free, React) for all transitions: spring-based card swipes with slight rotation as they fly off-screen, button press scale-down + bounce-back, confetti on milestones, a gentle shimmer on skeleton loaders instead of a plain spinner. Respect `prefers-reduced-motion` and provide an in-app toggle to dial animation down for users who want it calmer.

## 7. Technical Architecture

### 7.1 Frontend Stack

Next.js (React) + TypeScript; Tailwind CSS for styling; Framer Motion for animation; shadcn/ui as a base component layer, restyled to match the brand system above (never shipped with its default look); React Query for data fetching/caching; built as an installable PWA so it feels app-like on mobile; virtualized photo grids (e.g. `react-virtuoso`) so a 20,000-photo library never chokes the browser.

### 7.2 Backend Stack

Node.js with either NestJS or Express for the API layer; a job queue (BullMQ on Redis) for the scan pipeline, since OCR/face-detection/hashing on tens of thousands of images must run as background jobs with live progress reported back over WebSockets, never blocking a request; PostgreSQL as the primary database, with the `pgvector` extension if you want similarity search on face/image embeddings beyond simple clustering.

### 7.3 Image Intelligence Pipeline (Free/Open-Source First)

Default the whole scan engine to free and open-source libraries so the product has no per-image cloud-API cost at the core tier: Tesseract.js (OCR), OpenCV.js (blur/exposure analysis), `blockhash-core` (perceptual hashing), `face-api.js` (face detection + embeddings), OpenStreetMap Nominatim (reverse geocoding, respecting its usage policy/rate limits). Treat paid options (Google Cloud Vision, AWS Rekognition) strictly as an optional, clearly-labeled "Pro accuracy mode" upgrade later, not a dependency of the core product.

### 7.4 Core Data Model

Minimum tables: `users`; `google_accounts` (encrypted OAuth tokens, never stored in plaintext); `import_batches` (source: `picker` or `takeout`, status, progress counters); `media_items` (source id, thumbnail URL/local cache reference, taken-at timestamp, GPS lat/lon, file hash, perceptual hash, category tags array, face-cluster id, duplicate-of reference, status: `kept` / `trashed` / `undecided`); `albums` (type: `auto` / `manual` / `shared`); `face_clusters`; `share_links` (token, permission level, optional expiry, optional password hash).

### 7.5 Auth & Google Integration Details

Google OAuth 2.0 via NextAuth.js (or Firebase Auth) for sign-in. Request the Picker scope `https://www.googleapis.com/auth/photospicker.mediaitems.readonly` for read access through picker sessions, and `photoslibrary.appendonly` / `photoslibrary.edit.appcreateddata` only if/when you add a feature that uploads or edits Taswir-created content back into the user's real Google Photos library. Encrypt refresh tokens at rest; never log raw tokens; follow Google's API Services User Data Policy, including its restrictions on using photo data for anything beyond the stated purpose.

### 7.6 Hosting & Infrastructure

Frontend on Vercel or Netlify; backend workers on Render, Railway, Fly.io, or Google Cloud Run (containerized so the OCR/face-detection pipeline can scale horizontally under load); object storage (Cloudflare R2 or an S3-compatible bucket) only for cached thumbnails/derived data — avoid permanently storing full-resolution copies of users' original photos unless the user explicitly opts into that for performance reasons.

## 8. Privacy, Security & Compliance

* Explicit, plain-language consent screens before any Google import begins, explaining in one short sentence each what Picker access and Takeout import do and don't allow — no legalese wall.
* Encrypt OAuth refresh tokens and any cached thumbnails at rest; never log raw tokens or full-resolution image bytes.
* Face embeddings and OCR text stay inside Taswir's own pipeline by default — photos are never sent to a third-party ML vendor unless the user explicitly opts into a future "Pro accuracy mode."
* One-click full data export and full account/data deletion from settings, wiping cached thumbnails, embeddings, and all derived data — not just the account row.
* Comply with Google's API Services User Data Policy: use Google user data only for the features disclosed to the user, and never use it to train generalized ML models.
* Rate-limit and gracefully retry every Google API call; never silently drop part of a user's import on a 429.

## 9. Non-Functional Requirements

* Performance: lazy-loaded, virtualized photo grids; background job processing with live progress pushed over WebSockets so the UI never freezes mid-scan.
* Accessibility: WCAG 2.1 AA contrast ratios maintained even within the vibrant color system in Section 6; full keyboard navigation for the swipe flow; a reduced-motion toggle; alt text generated from OCR/scene tags where available.
* Scalability: queue-based image processing scales horizontally; the data model should handle a single user's library hitting 50,000+ items without the UI degrading.
* Reliability: every destructive action (trash, cluster-merge, revoking a share link) stays reversible for a defined grace window before it becomes permanent.

## 10. Suggested Build Order — MVP to Full Product

1. Google OAuth + a single Picker-session import → plain photo grid → manual swipe keep/trash, no ML yet. Ship this first to validate the core swipe loop before adding any intelligence.
2. Add the screenshot and document/receipt detector (filename + OCR heuristics) with auto-tagging.
3. Add exact and near-duplicate detection plus the dedicated duplicate-review screen.
4. Add the blur/bad-shot detector and its review screen.
5. Add auto-generated smart albums pulling from the tags above.
6. Build the Google Takeout bulk-import pipeline with a background job queue and live progress — this is what actually delivers "scan everything."
7. Add face detection/clustering and the People tab.
8. Add event/trip clustering with geocoded labels and the timeline view.
9. Add Taswir's native shared albums with real-time collaboration.
10. Add gamification (XP, streaks, confetti), the Memories/recap feed with auto-cut highlight reels, optional sound effects, full animation polish, PWA packaging, and an accessibility pass, and a security/privacy audit before public launch.

## 11. Final Directive

Build everything above as one coherent product, not a demo of a single feature. Treat Section 4's Google API constraint as non-negotiable: never generate an import flow that assumes old-style full-library API access, and never promise direct in-app deletion from Google Photos — route that through the deep-link hand-off described in 5.10 instead. Default the image-intelligence stack to the free, open-source libraries named in Section 7.3 before reaching for any paid API. Ship the full Gen Z / Gen Alpha visual and motion language from day one — the colors, fonts, swipe gestures, and playful copy in Sections 5 and 6 — rather than a generic gray dashboard that gets "reskinned later." If time is short, prioritize the swipe-to-sort core loop (5.3) and the scan engine (5.2) above every other feature; everything else in Section 5 layers on top of those two.
