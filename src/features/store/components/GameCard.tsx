import { memo } from 'react'
import { Gamepad2, Star, Monitor, Apple, Terminal, Heart, Trash2 } from 'lucide-react'
import type { SearchItem, AppDetails } from '../../../types'
import { formatPrice, convertPrice, formatConverted, scoreGrade } from '../../../lib/format'

type CardItem = {
  appid: number
  name: string
  image: string
  price: SearchItem['price']
  percent?: number | null
  metascore?: number | null
  platforms: Record<string, boolean>
}

/** Seed the detail view from search data while full metadata loads. */
export function seedToDetails(appid: number, item: CardItem, seedHasHeader = false): AppDetails {
  return {
    appid,
    name: item.name,
    // Search thumbnails differ from detail headers; wishlist entries already use header images.
    headerImage: seedHasHeader ? item.image : '',
    shortDescription: '',
    developers: [],
    releaseDate: '',
    price: item.price
      ? {
          currency: item.price.currency,
          initial: item.price.initial,
          final: item.price.final,
          discount: item.price.discount,
          initialFormatted: item.price.initialFormatted || '',
          finalFormatted: item.price.finalFormatted || '',
        }
      : null,
    genres: [],
    screenshots: [],
    movies: [],
    achievementsTotal: 0,
    metascore: item.metascore ?? null,
    platforms: item.platforms || {},
  }
}

export const GameCard = memo(function GameCard({ item, targetCurrency, rates, inWishlist, onToggleWish, onOpen, seedHasHeader, removable }: {
  item: CardItem; targetCurrency: string; rates: Record<string, number> | null;
  inWishlist: boolean;
  onToggleWish: (item: CardItem, isIn: boolean) => void;
  onOpen: (appid: number, seed?: CardItem, seedHasHeader?: boolean) => void;
  seedHasHeader?: boolean; removable?: boolean
}) {
  const price = item.price
  const hasDiscount = !!price && price.discount > 0
  const isFree = !!price && price.final === 0 && price.initial === 0
  const converted = convertPrice(price, targetCurrency, rates)
  const finalLabel = price?.finalFormatted || (isFree ? '免费' : formatPrice(price))
  const initialLabel = price?.initialFormatted
  const handleOpen = () => onOpen(item.appid, item, seedHasHeader)
  const handleWish = () => onToggleWish(item, inWishlist)
  return (
    <div className="game-card glass" onClick={handleOpen} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleOpen() }}>
      <div className="card-cover">
        {item.image ? (
          <img src={item.image} alt={item.name} loading="lazy" />
        ) : (
          <div className="cover-fallback"><Gamepad2 size={28} /></div>
        )}
        <div className="card-cover-overlay" />
        {hasDiscount && (
          <div className="discount-corner">
            <span>-{price!.discount}%</span>
          </div>
        )}
        <button
          className={`card-wish ${inWishlist ? 'active' : ''}`}
          onClick={(e) => { e.stopPropagation(); handleWish() }}
          title={inWishlist ? '在 Steam 页面移除（需登录）' : '在 Steam 页面加入（需登录）'}
        >
          <Heart size={16} fill={inWishlist ? 'currentColor' : 'none'} />
        </button>
        {removable && (
          <button className="card-remove" onClick={(e) => { e.stopPropagation(); handleWish() }} title="在 Steam 页面移除（需登录）">
            <Trash2 size={14} />
          </button>
        )}
        <div className="platforms">
          {item.platforms?.windows && <Monitor size={13} />}
          {item.platforms?.mac && <Apple size={13} />}
          {item.platforms?.linux && <Terminal size={13} />}
        </div>
      </div>
      <div className="card-body">
        <div className="card-title-row">
          <h3 title={item.name}>{item.name}</h3>
          <span className="card-score">
            {item.percent != null && item.percent > 0 ? (
              <span className={`meta-score grade-${scoreGrade(item.percent)}`}>
                <Star size={12} fill="currentColor" /> {item.percent}%
              </span>
            ) : item.metascore != null && item.metascore > 0 ? (
              <span className={`meta-score grade-${scoreGrade(item.metascore)}`}>
                <Star size={12} fill="currentColor" /> {item.metascore}
              </span>
            ) : null}
          </span>
        </div>
        <div className="card-meta-row">
          <span className={`price ${hasDiscount ? 'discounted' : ''}`}>
            {hasDiscount && initialLabel && <span className="price-initial">{initialLabel}</span>}
            <span>{finalLabel}</span>
            {converted && <small className="price-converted">{formatConverted(converted)}</small>}
          </span>
        </div>
      </div>
    </div>
  )
})

export type { CardItem }
