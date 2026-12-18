/**
 * 外部依赖配置（单一数据源）
 * ------------------------------------------------------------------
 * 把 Steam 端点、CDN、汇率服务、请求头、缓存时长、兜底汇率、币种表
 * 等「会变、且与业务逻辑无关」的常量集中在此。业务层（steam-api.cjs）
 * 只依赖这里导出的 URL 构造函数与常量，不再散落硬编码。
 * 换域名、换汇率源、调缓存策略，只改这一个文件。
 */

/** Steam 服务域名 */
const STEAM_STORE_ORIGIN = 'https://store.steampowered.com'
const STEAM_CDN_ORIGIN = 'https://shared.fastly.steamstatic.com'
const STEAM_CAPSULE_PATH = '/store_item_assets/steam/apps'

/** 汇率服务：以 CNY 为基准 */
const EXCHANGE_RATE_ENDPOINT = 'https://open.er-api.com/v6/latest/CNY'
const EXCHANGE_RATE_BASE = 'CNY'

/** 请求头：伪装成普通浏览器 + 绕过年龄门槛 */
const HTTP_HEADERS = {
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  acceptLanguage: 'en-US,en;q=0.9',
  ageGateCookie: 'birthtime=283993201; lastagecheckage=1-January-1979; wants_mature_content=1; mature_content=1',
}

/** 网络参数 */
const NETWORK = {
  timeoutMs: 20000,
  retryBaseDelayMs: 500,
  retryCount: 1,
}

/** 缓存时长（毫秒） */
const CACHE_TTL = {
  search: 10 * 60 * 1000,
  detail: 10 * 60 * 1000,
  meta: 10 * 60 * 1000,
  wishlist: 10 * 60 * 1000,
  rates: 12 * 60 * 60 * 1000,
  discover: 15 * 60 * 1000,
  staleCleanup: 30 * 24 * 60 * 60 * 1000,
}

/** 内存缓存上限（条目数）：超限淘汰最早条目，防止长期运行内存无限增长 */
const CACHE_MAX_ENTRIES = 200

/** 磁盘缓存定期清理间隔（毫秒）：启动时清理一次，此后按此间隔自动清理 */
const DISK_CLEANUP_INTERVAL = 6 * 60 * 60 * 1000

/** 区域 → 币种码（把搜索页已格式化的价格还原为「分」时需要） */
const CC_CURRENCY = {
  CN: 'CNY', US: 'USD', HK: 'HKD', TW: 'TWD', JP: 'JPY',
  GB: 'GBP', DE: 'EUR', FR: 'EUR', KR: 'KRW', CA: 'CAD', AU: 'AUD', BR: 'BRL', RU: 'RUB',
}

/** 无小数位的币种 */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'TWD'])

/** 兜底静态汇率（离线时使用，以 CNY 为基准） */
const FALLBACK_RATES = {
  CNY: 1, USD: 0.149, HKD: 1.167, TWD: 4.941,
  JPY: 24.15, GBP: 0.1166, EUR: 0.1392, KRW: 200.6,
}

/** 详情 filters：基础字段 + 可选媒体字段 */
const DETAIL_FILTERS = {
  base: [
    'basic', 'price_overview', 'categories', 'genres', 'release_date',
    'developers', 'publishers', 'metacritic', 'achievements', 'platforms', 'content_descriptors',
  ],
  media: ['screenshots', 'movies'],
}

/** 商店页按区域回退顺序（锁区游戏换区取数据） */
const STORE_REGION_FALLBACK = ['HK', 'US', 'CN', 'JP']

/** SteamID64 推导基点：SteamID64 = 基点 + accountid */
const STEAM_ID64_BASE = '76561197960265728'

/** 旧模块遗留缓存文件名（启动时清理过期项） */
const LEGACY_CACHE_FILES = ['library-cache.json', 'localized-names.json']

/** 本机 Steam 安装路径（用于自动检测 Steam ID；找不到时用户仍可手动填写） */
const STEAM_INSTALL_ROOTS = [
  'D:\\Steam',
  'C:\\Program Files (x86)\\Steam',
  'C:\\Program Files\\Steam',
]

/** 更名前的 userData 目录名（一次性迁移旧设置） */
const LEGACY_USERDATA_DIR = 'steam-vault'

/** URL 构造函数：所有对外部服务的访问都从这里生成 */
const urls = {
  searchPage: (term, cc, lang) =>
    `${STEAM_STORE_ORIGIN}/search/?term=${encodeURIComponent(term)}&cc=${cc.toLowerCase()}&l=${lang}`,
  storeSearch: (term, lang, cc) =>
    `${STEAM_STORE_ORIGIN}/api/storesearch/?term=${encodeURIComponent(term)}&l=${lang}&cc=${cc}`,
  appDetails: (appid, cc, lang, filters) =>
    `${STEAM_STORE_ORIGIN}/api/appdetails?appids=${appid}&cc=${cc}&l=${lang}&filters=${filters}`,
  appPage: (appid, cc, lang) =>
    `${STEAM_STORE_ORIGIN}/app/${appid}/?cc=${cc}&l=${lang}`,
  appreviews: (appid, cc) =>
    `${STEAM_STORE_ORIGIN}/appreviews/${appid}?json=1&language=all&purchase_type=all&num_per_page=0&filter=summary&cc=${cc}`,
  wishlist: (steamid, lang, cc) =>
    `${STEAM_STORE_ORIGIN}/wishlist/profiles/${steamid}/?l=${lang}&cc=${cc}`,
  featuredCategories: (cc, lang) =>
    `${STEAM_STORE_ORIGIN}/api/featuredcategories/?cc=${encodeURIComponent(cc)}&l=${encodeURIComponent(lang)}`,
  specialsSearch: (cc, lang) =>
    `${STEAM_STORE_ORIGIN}/search/results/?query&start=0&count=50&dynamic_data=&sort_by=_ASC&category1=998&specials=1&os=win&infinite=1&cc=${encodeURIComponent(cc)}&l=${encodeURIComponent(lang)}`,
  headerImage: (appid) =>
    `${STEAM_CDN_ORIGIN}${STEAM_CAPSULE_PATH}/${appid}/header.jpg`,
  storePage: (appid) =>
    `${STEAM_STORE_ORIGIN}/app/${appid}/`,
  officialWishlist: () =>
    `${STEAM_STORE_ORIGIN}/wishlist/`,
}

module.exports = {
  urls,
  EXCHANGE_RATE_ENDPOINT,
  EXCHANGE_RATE_BASE,
  HTTP_HEADERS,
  NETWORK,
  CACHE_TTL,
  CACHE_MAX_ENTRIES,
  DISK_CLEANUP_INTERVAL,
  CC_CURRENCY,
  ZERO_DECIMAL,
  FALLBACK_RATES,
  DETAIL_FILTERS,
  STORE_REGION_FALLBACK,
  STEAM_ID64_BASE,
  LEGACY_CACHE_FILES,
  STEAM_INSTALL_ROOTS,
  LEGACY_USERDATA_DIR,
}
