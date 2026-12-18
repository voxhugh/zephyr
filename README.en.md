# Zephyr

<p align="center">
  <strong>A fast, focused Steam store search app for Windows.</strong>
</p>

<p align="center">
  Search games, check discounts, explore player reviews, and discover popular deals.<br />
  Find your next game without opening the full Steam client.
</p>

<p align="center">
  English · <a href="README.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/voxhugh/zephyr/releases/latest">Download latest release</a> ·
  <a href="https://github.com/voxhugh/zephyr/issues">Report an issue</a>
</p>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/01-store.png" alt="Zephyr store search" width="88%" />
</p>

<p align="center">
  <img src="docs/screenshots/02-detail.png" alt="Zephyr game details" width="88%" />
</p>

<p align="center">
  <img src="docs/screenshots/03-wishlist.png" alt="Zephyr wishlist" width="88%" />
</p>

<p align="center">
  <img src="docs/screenshots/04-settings.png" alt="Zephyr settings" width="88%" />
</p>

## Why Zephyr?

Steam has a huge catalog, but sometimes you just want quick answers:

- What does this game look like, and what is it called in the store?
- Is it on sale, and how much does it cost?
- What do players think of it?
- How does its price compare across Steam regions?
- What is popular or discounted right now?

Zephyr brings these everyday store details into a lightweight desktop interface. It focuses on **Steam store search and discovery** rather than trying to replace the Steam client.

## Features

### 🔎 Search & Discover

- Search the Steam store by game name.
- Browse game artwork, titles, prices, and discounts.
- Explore popular and discounted games using Steam store data.
- Shuffle discovery results to find more games with fewer repeated searches.

### 💰 Pricing & Regions

- See the original price, current price, and discount percentage.
- Switch Steam store regions to check regional pricing.
- Convert prices into a selected target currency.
- Cache exchange rates and provide fallback rates when offline.

### ⭐ Game Information

- View game details, descriptions, and store metadata.
- Check Steam user reviews and positive review rates.
- Browse user tags to get a quick sense of a game's genre and themes.

### ❤️ Wishlist

- Load a public Steam wishlist using a SteamID64.
- Refresh wishlist data manually.
- Open the official Steam page to add or remove a game.

### ⚡ Networking & Performance

- Supports the system proxy and manually configured proxies.
- Includes retry and direct-connection fallback handling for network requests.
- Uses in-memory and disk caching, plus request deduplication, to reduce redundant requests.
- Applies cache expiration and removes stale legacy cache files.

## Download & Install

**Platform: Windows x64**

Visit [GitHub Releases](https://github.com/voxhugh/zephyr/releases/latest) to download the latest installer.

Latest release: **v1.2.0**

Direct download:

[Zephyr-1.2.0-setup.exe](https://github.com/voxhugh/zephyr/releases/download/v1.2.0/Zephyr-1.2.0-setup.exe)

Run the installer and follow the setup instructions.

## Getting Started

### 1. Set your SteamID64

The wishlist feature requires a SteamID64. Zephyr attempts to detect it from the local Steam installation, and you can also enter it manually in Settings.

Your Steam wishlist must be public for Zephyr to read it.

### 2. Choose a store region and target currency

- **Store region** determines which Steam storefront is queried for prices.
- **Target currency** is used for price conversion.

These settings are independent and can be configured separately.

### 3. Configure a proxy (optional)

If Steam Store requests are unreliable on your network, configure the system proxy or enter a proxy address in Settings.

## How Wishlist Access Works

Zephyr reads publicly available Steam wishlist data. It does not require you to sign in to Steam inside the app or provide a Steam Web API key.

Adding or removing a wishlist item opens the corresponding official Steam page. After completing the action there, return to Zephyr and refresh your wishlist.

## Development

### Requirements

- Node.js
- npm
- Windows x64 for running and packaging the desktop app

### Clone the repository

```bash
git clone https://github.com/voxhugh/zephyr.git
cd zephyr
npm install
```

### Run in development

Start the frontend development server:

```bash
npm run dev
```

Run the full Electron desktop app:

```bash
npm run electron:dev
```

### Build the installer

```bash
npm run dist
```

Build artifacts are written to the project's `release/` directory.

## Tech Stack

| Technology | Purpose |
| --- | --- |
| Electron | Desktop application runtime |
| React | User interface |
| TypeScript | Type system |
| Vite | Frontend development and build tooling |
| electron-builder | Windows installer packaging |

## Project Structure

```text
zephyr/
├── electron/       # Electron main process, preload, and Steam data requests
├── src/            # React UI and components
├── public/         # Static frontend assets
├── build/          # Application build resources
├── docs/
│   └── screenshots/  # README screenshots
├── archive/        # Archived legacy implementations
├── README.md
└── README.en.md
```

## Scope

Zephyr is designed for Steam store search, pricing, game information, and wishlist browsing.

It is not a replacement for the Steam client and does not launch, update, or manage locally installed games. Archived game-library code remains in the repository but is not part of the current default app's core feature set.

## Feedback & Contributions

Found a bug or have an idea? Please open an issue in [GitHub Issues](https://github.com/voxhugh/zephyr/issues).

Contributions are welcome. Feel free to fork the repository and submit a Pull Request.

## License

This project is open source under the [MIT License](LICENSE).

---

<p align="center">
  <strong>Zephyr — Find your next game, instantly.</strong>
</p>
