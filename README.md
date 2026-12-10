# YARTZ: Outbreak Cabin — Modular GitHub Pages + Google Sites Build

## Folder Structure
- `index.html` — Thin HUD, PS5 Home Menu, and modal markup
- `css/style.css` — PS5 glassmorphism, CRT scanlines, and camera FX overlays
- `js/config.js` — Cart strains, 3-night wave tuning, render resolutions, and camera FX
- `js/audio.js` — Procedural Web Audio synthesizer + Personal Walkman MP3 player
- `js/state.js` — Game state, cached HUD updates, and `localStorage` cross-stage save sync
- `js/world.js` — Three.js low-res retro renderer, planar water reflections, cabin, pond, farm, and 510 device
- `js/entities.js` — Pooled vapor plumes, O-rings, sparks, zombie AI, and lock-on target box
- `js/ui.js` — Interactable registry, workbench physics, graveyard salvage, and day/night lifecycle
- `js/main.js` — Input bindings, animation loop, and `?stage=` URL launcher

## Hosting on GitHub Pages & Embedding in Google Sites
1. Upload the contents of this folder to your GitHub repository (so `index.html`, `css/`, and `js/` are at the repo root).
2. In GitHub: **Settings → Pages → Deploy from a branch (`main` / `root`)**.
3. Copy your live GitHub Pages URL (e.g. `https://ithomas481-alt.github.io/yartz-outbreak-cabin/`).
4. In **Google Sites**, click **Insert → Embed → By URL** and paste your GitHub Pages URL!
   - Optional direct stage links for separate Google Sites subpages (inventory saves automatically via `localStorage`):
     - `?stage=day1`
     - `?stage=night1`
     - `?stage=day2`
     - `?stage=night2`
     - `?stage=day3`
     - `?stage=night3`
