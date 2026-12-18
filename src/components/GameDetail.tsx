import { useEffect, useState } from 'react'
import { X, Loader2, Images, Video, ExternalLink, Tag, Calendar, Building2, ThumbsUp, Play, Heart, HeartOff } from 'lucide-react'
import type { AppDetails, Reviews } from '../types'
import { convertPrice, formatConverted, reviewTier } from '../lib/format'
import { urls } from '../lib/config'

interface Props {
  appid: number
  detail: AppDetails | null
  reviews: Reviews | null
  userTags: string[]
  loading: boolean
  showMedia: boolean
  targetCurrency: string
  rates: Record<string, number> | null
  inWishlist: boolean
  onToggleWishlist: () => void
  onClose: () => void
}

export function GameDetail({ appid, detail, reviews, userTags, loading, showMedia, targetCurrency, rates, inWishlist, onToggleWishlist, onClose }: Props) {
  const converted = convertPrice(detail?.price ?? null, targetCurrency, rates)
  const [mediaTab, setMediaTab] = useState<'screenshots' | 'videos'>('screenshots')
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [heroLoaded, setHeroLoaded] = useState(false)
  useEffect(() => { setHeroLoaded(false) }, [detail?.headerImage])

  const openStore = () => window.steamVault.openExternal(urls.storePage(appid))

  const review = loading && !reviews
    ? { label: '读取评价中', tone: 'unknown' as const }
    : reviewTier(reviews?.percent ?? null, reviews?.reviewScoreDesc)

  return (
    <div className="detail-backdrop" onClick={onClose}>
      <div className="detail-panel glass" onClick={(e) => e.stopPropagation()}>
        <button className="detail-close" onClick={onClose} title="关闭"><X size={20} /></button>

        {loading && !detail && (
          <div className="detail-loading">
            <Loader2 size={32} className="spin" />
            <p>正在载入游戏信息…</p>
          </div>
        )}

        {detail && (
          <>
            <div className="detail-hero">
              {detail.headerImage ? (
                <>
                  <div className="detail-cover-placeholder" />
                  <img
                    key={detail.headerImage}
                    src={detail.headerImage}
                    alt={detail.name}
                    className={`detail-cover ${heroLoaded ? 'ready' : ''}`}
                    onLoad={() => setHeroLoaded(true)}
                  />
                </>
              ) : (
                <div className="detail-cover-placeholder" />
              )}
              <div className="detail-hero-fade" />
              <div className="detail-hero-content">
                <h1>{detail.name}</h1>
                <div className="detail-hero-meta">
                  <span className="reviews-chip">
                    <ThumbsUp size={14} /> {review.label}
                  </span>
                  {reviews && reviews.totalReviews > 0 && (
                    <span className="reviews-count">{reviews.totalReviews.toLocaleString()} 篇评价</span>
                  )}
                  {loading && <span className="detail-inline-loading"><Loader2 size={12} className="spin" /> 载入详情…</span>}
                </div>
              </div>
            </div>

            <div className="detail-scroll">
              <div className="detail-toprow">
                <div className="detail-price-block">
                  {detail.price?.discount ? (
                    <>
                      <span className="price-original">{detail.price.initialFormatted}</span>
                      <span className="price-discount">-{detail.price.discount}%</span>
                      <span className="price-final">{detail.price.finalFormatted}</span>
                    </>
                  ) : (
                    <span className="price-final">{detail.price?.finalFormatted || '价格暂不可用'}</span>
                  )}
                  {converted && <span className="price-converted-inline">{formatConverted(converted)}</span>}
                </div>
                <div className="detail-actions">
                  <button
                    className={`detail-wish ${inWishlist ? 'active' : ''}`}
                    onClick={onToggleWishlist}
                    title={inWishlist ? '在 Steam 官方页移除愿望单（需已登录）' : '在 Steam 官方页加入愿望单（需已登录）'}
                  >
                    {inWishlist ? <HeartOff size={15} /> : <Heart size={15} />}
                    {inWishlist ? '已在愿望单 · 移除' : '加入愿望单'}
                    <ExternalLink size={12} />
                  </button>
                  <button className="store-link" onClick={openStore}>
                    在 Steam 中查看 <ExternalLink size={14} />
                  </button>
                </div>
              </div>

              <p className="detail-desc">{detail.shortDescription || '暂无简介'}</p>

              <div className="detail-info-grid">
                <div className="info-item"><Calendar size={15} /><div><label>发行日期</label><span>{detail.releaseDate || '—'}</span></div></div>
                <div className="info-item"><Building2 size={15} /><div><label>开发商</label><span>{detail.developers.join(', ') || '—'}</span></div></div>
                {detail.achievementsTotal > 0 && <div className="info-item"><Tag size={15} /><div><label>成就</label><span>{detail.achievementsTotal} 项</span></div></div>}
                {detail.metascore && <div className="info-item"><ThumbsUp size={15} /><div><label>媒体评分</label><span>{detail.metascore} / 100</span></div></div>}
              </div>

              <div className="tags-section">
                <h3><Tag size={15} /> 玩家标签</h3>
                <div className="tags">
                  {userTags.length > 0
                    ? userTags.map((t) => <span key={t} className="tag">{t}</span>)
                    : detail.genres.map((g) => <span key={g} className="tag genre">{g}</span>)}
                </div>
              </div>

              {showMedia && (detail.screenshots.length > 0 || detail.movies.length > 0) && (
                <div className="media-section">
                  <div className="media-tabs">
                    {detail.screenshots.length > 0 && (
                      <button className={mediaTab === 'screenshots' ? 'active' : ''} onClick={() => setMediaTab('screenshots')}>
                        <Images size={15} /> 截图 ({detail.screenshots.length})
                      </button>
                    )}
                    {detail.movies.length > 0 && (
                      <button className={mediaTab === 'videos' ? 'active' : ''} onClick={() => setMediaTab('videos')}>
                        <Video size={15} /> 视频 ({detail.movies.length})
                      </button>
                    )}
                  </div>
                  {mediaTab === 'screenshots' && (
                    <div className="media-grid">
                      {detail.screenshots.slice(0, 8).map((src, i) => (
                        <button key={i} className="shot" onClick={() => setLightbox(src)}>
                          <img src={src} alt={`截图 ${i + 1}`} loading="lazy" />
                        </button>
                      ))}
                    </div>
                  )}
                  {mediaTab === 'videos' && (
                    <div className="media-grid">
                      {detail.movies.map((m) => (
                        <div key={m.id} className="video-card">
                          {m.mp4 ? (
                            <video src={m.mp4} poster={m.thumbnail} controls preload="none" />
                          ) : (
                            <img src={m.thumbnail} alt={m.name} />
                          )}
                          <span className="video-name"><Play size={12} fill="currentColor" /> {m.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {!loading && !detail && (
          <div className="detail-loading"><p>无法载入游戏信息，请检查网络后重试</p></div>
        )}

        {lightbox && (
          <div className="lightbox" onClick={() => setLightbox(null)}>
            <img src={lightbox} alt="预览" onClick={(e) => e.stopPropagation()} />
            <button onClick={() => setLightbox(null)}><X size={24} /></button>
          </div>
        )}
      </div>
    </div>
  )
}
