const path = require('node:path')

function createMainWindow({ BrowserWindow, preloadPath, iconPath, appRoot, onClosed }) {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'Zephyr · 一搜即达',
    icon: iconPath,
    backgroundColor: '#00000000',
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' } : {}),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  })

  if (process.env.DEV_SERVER_URL) {
    window.loadURL(process.env.DEV_SERVER_URL)
  } else {
    const distDir = process.env.ZEPHYR_DIST_DIR
      ? path.resolve(process.env.ZEPHYR_DIST_DIR)
      : path.join(appRoot, '../dist')
    window.loadFile(path.join(distDir, 'index.html'))
  }

  window.on('closed', onClosed)
  return window
}

module.exports = { createMainWindow }
