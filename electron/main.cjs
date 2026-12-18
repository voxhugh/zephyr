const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const steam = require('./steam-api.cjs')
const cfg = require('./config.cjs')

let mainWindow = null

/* ---------------- 设置持久化 ---------------- */
// 更名 Steam Vault → Zephyr 后，把旧 userData 目录的设置迁移过来（仅一次）
function migrateLegacyUserData() {
  try {
    const cur = app.getPath('userData')
    const curSettings = path.join(cur, 'settings.json')
    if (fs.existsSync(curSettings)) return
    const legacy = path.join(path.dirname(cur), cfg.LEGACY_USERDATA_DIR)
    const legacySettings = path.join(legacy, 'settings.json')
    if (fs.existsSync(legacySettings)) {
      fs.mkdirSync(cur, { recursive: true })
      fs.copyFileSync(legacySettings, curSettings)
    }
  } catch (e) {}
}
migrateLegacyUserData()

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json')
const DEFAULT_SETTINGS = {
  steamId: '',
  cc: 'CN',
  lang: 'schinese',
  targetCurrency: 'AUTO', // 目标显示货币（AUTO=跟随价格区域）
  proxy: 'system', // 'system' | 'custom'；system 模式在有系统代理时走代理，无则自动直连
  customProxy: '', // 留空，仅在用户选择「自定义」时填写，不预置任何端口
  showMedia: false,
  theme: 'geek',
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8')
    const parsed = JSON.parse(raw)
    // 兼容历史存档：代理模式由 system/custom/none 三种简化为两种，旧 'none'(直连) 归到 'system'
    if (parsed.proxy === 'none') parsed.proxy = 'system'
    if (parsed.proxy !== 'custom') parsed.customProxy = ''
    // 1.2 起移除库存/成就，旧设置里的 API Key 不再需要
    delete parsed.apiKey
    // 主题固定为极客风，忽略历史存档里的旧主题值
    return { ...DEFAULT_SETTINGS, ...parsed, theme: 'geek' }
  } catch (e) {
    return { ...DEFAULT_SETTINGS }
  }
}
function saveSettings(s) {
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true })
    fs.writeFileSync(settingsPath(), JSON.stringify(s, null, 2), 'utf8')
    return true
  } catch (e) {
    return false
  }
}
let settings = loadSettings()

/* ---------------- Steam ID 自动识别 ---------------- */
function detectSteamId() {
  const candidates = []
  // 常见 Steam 安装路径
  const roots = cfg.STEAM_INSTALL_ROOTS
  for (const root of roots) {
    const userdata = path.join(root, 'userdata')
    try {
      if (!fs.existsSync(userdata)) continue
      const dirs = fs.readdirSync(userdata, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^\d+$/.test(d.name))
        .map((d) => ({ name: d.name, mtime: fs.statSync(path.join(userdata, d.name)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime)
      for (const d of dirs) {
        // SteamID64 = 基点 + accountid
        const steam64 = String(BigInt(cfg.STEAM_ID64_BASE) + BigInt(d.name))
        candidates.push({ accountId: d.name, steamId: steam64, source: userdata })
      }
    } catch (e) {}
  }
  // 从 config.vdf 里读取最近登录账号（更准）
  try {
    const root = roots.find((r) => fs.existsSync(path.join(r, 'config', 'loginusers.vdf')))
    if (root) {
      const vdf = fs.readFileSync(path.join(root, 'config', 'loginusers.vdf'), 'utf8')
      const re = /"(\d{17})"\s*\{[\s\S]*?"AccountName"\s*"([^"]+)"[\s\S]*?"mostrecent"\s*"1"/g
      let m
      while ((m = re.exec(vdf))) {
        candidates.unshift({ steamId: m[1], accountName: m[2], source: 'loginusers.vdf' })
      }
    }
  } catch (e) {}
  return candidates
}

/* ---------------- 窗口 ---------------- */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'Zephyr · 一搜即达',
    icon: path.join(__dirname, '../build/icon.ico'),
    // 全透明底色 + Windows 11 亚克力：让 webContents 区域也透出桌面壁纸
    backgroundColor: '#00000000',
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  })

  // 有 DEV_SERVER_URL 时走热更新；测试构建可用 ZEPHYR_DIST_DIR 指向 trash/dist；
  // 否则加载默认发行产物 dist/index.html（避免未启动 vite 时白屏）。
  if (process.env.DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.DEV_SERVER_URL)
  } else {
    const distDir = process.env.ZEPHYR_DIST_DIR
      ? path.resolve(process.env.ZEPHYR_DIST_DIR)
      : path.join(__dirname, '../dist')
    mainWindow.loadFile(path.join(distDir, 'index.html'))
  }

  mainWindow.on('closed', () => { mainWindow = null })
}

function applyProxySettings() {
  // 只有两种模式：自定义（填了地址才生效）；其余一律跟随系统。
  // 「跟随系统」本身在无系统代理时就是直连，无需单独的直连选项。
  if (settings.proxy === 'custom' && settings.customProxy) {
    steam.applyProxy(settings.customProxy)
  } else {
    steam.applyProxy('') // system：有系统代理走代理，没有则直连
  }
}

app.whenReady().then(() => {
  // 移除 Electron 默认 File/Edit/View/Window/Help 原生菜单：
  // 与应用的毛玻璃极简风格突兀，且功能与自绘侧边栏/顶栏完全冗余。
  // 保留系统级编辑快捷键（输入框复制/粘贴由 Chromium 原生支持）。
  Menu.setApplicationMenu(null)
  applyProxySettings()
  steam.cleanupCaches() // 启动时清理 userData 下超过 30 天的过期缓存
  // 定期自动清理（unref 不阻塞进程退出）：长期驻留时持续回收过期缓存文件
  const cleanupTimer = setInterval(() => steam.cleanupCaches(), cfg.DISK_CLEANUP_INTERVAL)
  if (cleanupTimer.unref) cleanupTimer.unref()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/* ---------------- IPC ---------------- */
function ipc(name, fn) {
  ipcMain.handle(name, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) }
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    }
  })
}

ipc('get-settings', () => settings)
ipc('save-settings', (s) => {
  settings = { ...settings, ...s }
  saveSettings(settings)
  applyProxySettings()
  return settings
})
ipc('detect-steam-id', () => detectSteamId())
ipc('search-store', (term, cc, lang) => steam.searchStore(term, cc || settings.cc, lang || settings.lang || 'schinese'))
ipc('get-app-details', (appid, includeMedia) => steam.getAppDetails(appid, settings.cc, settings.lang, !!includeMedia))
ipc('get-reviews', (appid) => steam.getReviews(appid, settings.cc, settings.lang))
ipc('get-store-meta', (appid) => steam.getStoreMeta(appid, settings.cc, settings.lang))
ipc('get-exchange-rates', () => steam.getExchangeRates())
ipc('get-discover', (cc, lang) => steam.getDiscover(cc || settings.cc, lang || settings.lang))
ipc('open-external', (url) => shell.openExternal(url))
ipc('open-path', (p) => shell.openPath(p))

/* 愿望单：读取账号真实数据（公开愿望单页），add/remove 走 Steam 官方链接由浏览器登录态写入 */
ipc('get-wishlist', (force) => steam.getWishlist(settings.steamId, settings.cc, settings.lang, !!force))
