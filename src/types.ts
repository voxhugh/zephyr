export interface Settings {
  steamId: string
  cc: string
  lang: string
  targetCurrency: string // 目标显示货币，配合价格区域做换算（如港区价换算成人民币）
  proxy: 'system' | 'custom'
  customProxy: string
  showMedia: boolean
  autoCheckUpdates: boolean
  theme: 'geek'
}

export interface SearchItem {
  appid: number
  name: string
  price: {
    currency: string
    initial: number
    final: number
    discount: number
    initialFormatted?: string
    finalFormatted?: string
  } | null
  image: string
  percent?: number | null
  metascore?: number | null
  platforms: Record<string, boolean>
}

export interface Reviews {
  reviewScoreDesc: string
  totalPositive: number
  totalNegative: number
  totalReviews: number
  percent: number | null
}

export interface Movie {
  id: number
  name: string
  thumbnail: string
  mp4: string
  webm: string
}

export interface AppDetails {
  appid: number
  name: string
  headerImage: string
  shortDescription: string
  developers: string[]
  releaseDate: string
  price: {
    currency: string
    initial: number
    final: number
    discount: number
    initialFormatted: string
    finalFormatted: string
  } | null
  genres: string[]
  screenshots: string[]
  movies: Movie[]
  achievementsTotal: number
  metascore: number | null
  platforms: Record<string, boolean>
}

export interface DetectedAccount {
  steamId: string
  accountId?: string
  accountName?: string
  source: string
}

export interface IpcResult<T> {
  ok: boolean
  data?: T
  error?: string
}

export interface SteamVaultBridge {
  getSettings(): Promise<IpcResult<Settings>>
  saveSettings(s: Partial<Settings>): Promise<IpcResult<Settings>>
  detectSteamId(): Promise<IpcResult<DetectedAccount[]>>
  searchStore(term: string, cc?: string, lang?: string): Promise<IpcResult<{ total: number; items: SearchItem[] }>>
  getAppDetails(appid: number, includeMedia?: boolean): Promise<IpcResult<AppDetails>>
  getStoreMeta(appid: number): Promise<IpcResult<{ reviews: Reviews | null; tags: string[] }>>
  getStoreReviews(appid: number): Promise<IpcResult<Reviews | null>>
  getUserTags(appid: number): Promise<IpcResult<string[]>>
  getExchangeRates(): Promise<IpcResult<Record<string, number>>>
  getDiscover(cc?: string, lang?: string): Promise<IpcResult<DiscoverItem[]>>
  openExternal(url: string): Promise<IpcResult<void>>
  getWishlist(force?: boolean): Promise<IpcResult<WishlistItem[]>>
  getUpdateStatus(): Promise<IpcResult<UpdateStatus>>
  checkForUpdates(): Promise<IpcResult<UpdateStatus>>
  downloadUpdate(): Promise<IpcResult<UpdateStatus>>
  onUpdateStatus(callback: (status: UpdateStatus) => void): () => void
}

export interface UpdateStatus {
  state: 'unsupported' | 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'installing' | 'error'
  message: string
  version?: string
  percent?: number
}

export interface DiscoverItem {
  appid: number
  name: string
  image: string
  tag: string
}

export interface WishlistItem {
  appid: number
  name: string
  image: string
  price: {
    currency: string
    initial: number
    final: number
    discount: number
    initialFormatted?: string
    finalFormatted?: string
  } | null
  percent: number | null
  platforms: Record<string, boolean>
  addedAt: number
}

declare global {
  interface Window {
    steamVault: SteamVaultBridge
  }
}
