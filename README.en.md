<div align="center">
  <img src="public/favicon.png" alt="Zephyr" width="112" />

  <h1>Zephyr</h1>

  <h5>Blazing-fast Steam store search for Windows.</h5>

  <p>English · <a href="README.md">简体中文</a></p>

  <p>
    <a href="https://github.com/voxhugh/zephyr/releases/latest"><img src="https://img.shields.io/github/v/release/voxhugh/zephyr?style=flat&color=4c8eda" alt="Release" /></a>
    <a href="https://github.com/voxhugh/zephyr/releases"><img src="https://img.shields.io/github/downloads/voxhugh/zephyr/total?style=flat&color=4fa88b" alt="Downloads" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/voxhugh/zephyr?style=flat&color=8b7bc7" alt="License" /></a>
    <img src="https://img.shields.io/badge/platform-Windows%20x64-6b7f95?style=flat" alt="Windows x64" />
  </p>
</div>

---

## Features

- 🔍 **Search & Discover** — Search Steam games and browse popular and discounted titles.
- 💸 **Regional Price Comparison** — Check prices across Steam regions and convert them to your preferred currency.
- ⭐ **Game Details & Reviews** — Explore game descriptions, player reviews, and tags.
- ❤️ **Steam Wishlist** — Load and manually refresh your public Steam wishlist.
- ⚡ **Lightweight & Responsive** — Memory and disk caching, request deduplication, proxy support, and network retries.

## Screenshots

<p align="center">
  <img src="docs/assets/screenshots/01-store.png" alt="Zephyr store search" width="90%" />
</p>
<p align="center">
  <img src="docs/assets/screenshots/02-detail.png" alt="Zephyr game details" width="90%" />
</p>
<p align="center">
  <img src="docs/assets/screenshots/03-wishlist.png" alt="Zephyr wishlist" width="90%" />
</p>

## Download

**Platform: Windows x64**

Visit [Releases](https://github.com/voxhugh/zephyr/releases/latest) to download and run the latest `Zephyr-*-setup.exe` installer.

The wishlist feature requires a SteamID64, and your Steam wishlist must be public. Zephyr does not require Steam sign-in or a Steam Web API key.

You can configure the store region and target currency independently in Settings. If you experience network access issues, configure your system proxy or enter one manually.

## Tech Stack

Electron · React · TypeScript · Vite · electron-builder

## Run Locally

```bash
git clone https://github.com/voxhugh/zephyr.git
cd zephyr
npm install
npm run electron:dev
```

To build the Windows installer:

```bash
npm run dist
```

See the [Developer & Maintenance Guide](docs/development/README.md) for project architecture, engineering standards, and maintenance practices.

## Contributing

Feel free to open an [Issue](https://github.com/voxhugh/zephyr/issues) to report bugs or share ideas, or submit a [Pull Request](https://github.com/voxhugh/zephyr/pulls) to help improve Zephyr.

## License

This project is licensed under the [MIT License](LICENSE).
