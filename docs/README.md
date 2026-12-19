# Documentation

This directory contains project documentation and curated application screenshots.

## Layout

- assets/screenshots/ — screenshots used by the project READMEs.
- development/ — developer and maintainer handbook.

Start with the [Zephyr Developer & Maintenance Guide](development/README.md) for architecture, coding rules, security boundaries, testing, maintenance, and release workflow.

Application runtime assets do not belong here:
- Vite-served static assets live in public/.
- Electron Builder packaging resources live in build/.

Keep screenshot filenames descriptive and update both README.md and README.en.md when replacing or adding preview images.
