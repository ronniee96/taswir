# Taswir ✦ تصویر

> **Your camera roll, sorted.** A client-side, zero-dependency Photo Sorter web app wrapped in a retro-futuristic Y2K & Frutiger Aero liquid glass window.

---

## ✦ Features

- **Liquid Glass & Aqua Chrome Window**: Translucent frosted chassis with Mac OS Aqua jewel window controls, holographic foil badges, and authentic Frutiger Aero wallpaper backdrop.
- **Fluid "Fish in a Swarm" Motion Physics**: Thumbnails rest in an organic 3D sunflower spiral pile (Fermat's spiral). Pressing <kbd>Space</kbd> launches them in cascading streams that bank and undulate like a school of fish into category pods.
- **Smart On-Device Classification**:
  - **Photos**: Screenshots, Night & moody, Golden hour, Sky & sea, Portrait shots, Everyday shots (via HTML5 Canvas pixel analysis).
  - **Videos**: Quick clips (<10s), B-roll (10–60s), Long takes (60s+).
  - **Duplicates**: Exact SHA-256 content hashing via Web Crypto API.
  - **Docs & Other**: Non-media files (PDFs, archives, text notes).
- **Interactive Category Gallery & Lightbox Viewer**: Click any category card to open a frosted glass gallery modal. Click any item for full-screen inspection with metadata and keyboard navigation (<kbd>←</kbd> / <kbd>→</kbd>).
- **Download & Export System**:
  - **Download Folders**: Pack selected categories or whole collections into a structured `.zip` archive or save directly to a chosen folder on your drive.
  - **Quick Category Download**: Click the `⬇` button on any category card to immediately export only that folder.
  - **Single File Save**: Direct download from the lightbox viewer.
- **Safe Disk Organization**:
  - Direct local folder selection via `window.showDirectoryPicker()`.
  - Prompts with **Move** or **Copy**.
  - **Never deletes, never overwrites** (auto-appends `(1)`, `(2)`).
  - Duplicates are isolated into `Duplicates/`.
  - **1-Click Undo**: Reverses all moves back to the original root folder.
- **100% Private & Offline-First**: Zero tracking, zero server uploads, no paid APIs.

---

## ✦ Keyboard Shortcuts

| Key | Action |
| --- | --- |
| <kbd>Space</kbd> | Run swarm sorting animation |
| <kbd>R</kbd> | Replay sorting animation |
| <kbd>Esc</kbd> | Close gallery, lightbox, or export modal |
| <kbd>←</kbd> / <kbd>→</kbd> | Navigate previous / next photo in lightbox |

---

## ✦ Local Development

Taswir is fully self-contained in `index.html`:

```bash
# Clone the repository
git clone https://github.com/ronniee96/taswir.git
cd taswir

# Serve locally
python3 -m http.server 8080
# Open http://localhost:8080 in Chrome
```

---

## ✦ License

MIT
