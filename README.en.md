# Zephyr · Instant Search

[简体中文](README.md) · **English**

A fast, focused **Steam store search** desktop app for Windows.

One job only: make looking up games, discounts, reviews, and regional prices quick and clean. Built with Electron + React + TypeScript + Vite, with a light glassmorphism UI that shows your wallpaper through it.

**Not included**: library sync, achievement profiles, API keys, or a local game database. Those are a different product.

## Screenshots

**Store search**

![Store search](docs/screenshots/01-store.png)

**Game detail**

![Game detail](docs/screenshots/02-detail.png)

**Wishlist**

![Wishlist](docs/screenshots/03-wishlist.png)

**Settings**

![Settings](docs/screenshots/04-settings.png)

## Features

- Search games in Chinese or English; names follow the selected store language
- Cover art, original / final price, discount badge, tiered positive-review score, user tags
- Switch price region + convert to a target currency (e.g. HK price shown as `¥255.4`)
- Game detail: description, developers, release date, metascore, user tags
- Real wishlist: read public wishlist; add / remove redirects to the official Steam page
- Dual-channel network fallback: auto-switch to direct connection on 403 / 429 / timeout / connection failure
- In-memory caching and request coalescing to reduce rate limiting; periodic disk-cache cleanup

## Quick start

**Installer**: run `release/Zephyr-1.2.0-setup.exe` and follow the wizard (optional install directory, desktop and Start-menu shortcuts). No bundling.

**Development**:

```bash
git clone https://github.com/voxhugh/zephyr.git
cd zephyr
npm install
npm run dev          # dev mode, output in trash/dist
npm run dist         # release build, NSIS installer in release/
```

For development use `npm run dev` (renderer) or `npm run electron:dev` (full app); only `npm run dist` produces the official installer.

## First-time setup

One thing only:

- **Steam ID 64**: for reading your public wishlist. Auto-detected from a local Steam install, or copy it from your profile page. No API key, no login.

**Proxy**: follow system (recommended) or enter a custom full address. No port is hardcoded.

**Region & currency**: the price region decides where to query prices; the target currency decides whether to convert.

## Wishlist notes

Steam has no public API for third-party wishlist writes, so:

- **Read**: scrape the public wishlist page, cached for 10 minutes, with manual refresh.
- **Add / remove**: open the game page and use the official button while logged in to Steam, then hit "Refresh" back in the app.

## Project structure

```
electron/
  config.cjs      centralized config: API endpoints, URL builders, rates, cache policy
  main.cjs        main process: window, IPC, settings persistence, Steam ID detection
  preload.cjs     secure bridge
  steam-api.cjs   search / detail / reviews / wishlist / rates / network fallback
src/
  lib/config.ts   frontend URL builders, currency symbols, default settings
  lib/format.ts   price and review-tier formatting
  components/     store / detail / wishlist / settings
archive/
  library-ui/     archived library UI (excluded from default build)
  library-core/   archived library / achievement data layer (excluded from default build)
```

## License

[MIT](LICENSE) © 2026 Vox

Built on open-source projects including Electron, React, and Vite; each dependency follows its own license.
