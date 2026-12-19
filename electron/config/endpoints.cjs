/** External service origins and URL builders. Keep resource paths here, not in business services. */
const { steamStoreOrigin: STEAM_STORE_ORIGIN, steamCdnOrigin: STEAM_CDN_ORIGIN, steamCapsulePath: STEAM_CAPSULE_PATH } = require('../../shared/steam-resources.json')
const EXCHANGE_RATE_ENDPOINT = 'https://open.er-api.com/v6/latest/CNY'

const urls = {
  searchPage: (term, cc, lang) => `${STEAM_STORE_ORIGIN}/search/?term=${encodeURIComponent(term)}&cc=${cc.toLowerCase()}&l=${lang}`,
  storeSearch: (term, lang, cc) => `${STEAM_STORE_ORIGIN}/api/storesearch/?term=${encodeURIComponent(term)}&l=${lang}&cc=${cc}`,
  appDetails: (appid, cc, lang, filters) => `${STEAM_STORE_ORIGIN}/api/appdetails?appids=${appid}&cc=${cc}&l=${lang}&filters=${filters}`,
  appPage: (appid, cc, lang) => `${STEAM_STORE_ORIGIN}/app/${appid}/?cc=${cc}&l=${lang}`,
  appreviews: (appid, cc) => `${STEAM_STORE_ORIGIN}/appreviews/${appid}?json=1&language=all&purchase_type=all&num_per_page=0&filter=summary&cc=${cc}`,
  wishlist: (steamid, lang, cc) => `${STEAM_STORE_ORIGIN}/wishlist/profiles/${steamid}/?l=${lang}&cc=${cc}`,
  featuredCategories: (cc, lang) => `${STEAM_STORE_ORIGIN}/api/featuredcategories/?cc=${encodeURIComponent(cc)}&l=${encodeURIComponent(lang)}`,
  specialsSearch: (cc, lang) => `${STEAM_STORE_ORIGIN}/search/results/?query&start=0&count=50&dynamic_data=&sort_by=_ASC&category1=998&specials=1&os=win&infinite=1&cc=${encodeURIComponent(cc)}&l=${encodeURIComponent(lang)}`,
  headerImage: (appid) => `${STEAM_CDN_ORIGIN}${STEAM_CAPSULE_PATH}/${appid}/header.jpg`,
  storePage: (appid) => `${STEAM_STORE_ORIGIN}/app/${appid}/`,
  officialWishlist: () => `${STEAM_STORE_ORIGIN}/wishlist/`,
}

module.exports = { urls, EXCHANGE_RATE_ENDPOINT }
