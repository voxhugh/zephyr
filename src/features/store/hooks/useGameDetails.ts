import { useCallback, useRef, useState } from 'react'
import type { AppDetails, Reviews } from '../../../types'
import type { CardItem } from '../components/GameCard'
import { seedToDetails } from '../components/GameCard'
import { urls } from '../../../lib/config'

export function useGameDetails(showMedia: boolean) {
  const [detailAppid, setDetailAppid] = useState<number | null>(null)
  const [detail, setDetail] = useState<AppDetails | null>(null)
  const [detailSeed, setDetailSeed] = useState<AppDetails | null>(null)
  const [reviews, setReviews] = useState<Reviews | null>(null)
  const [userTags, setUserTags] = useState<string[]>([])
  const requestId = useRef(0)

  const openDetail = useCallback(async (appid: number, seed?: CardItem, seedHasHeader = false) => {
    const id = ++requestId.current
    const seedHeader = seedHasHeader && seed ? seed.image : ''
    setDetailAppid(appid)
    setDetail(null)
    setDetailSeed(seed ? seedToDetails(appid, seed, seedHasHeader) : null)
    // Search cards already carry the review rate; paint it immediately and refine in the background.
    setReviews(seed?.percent != null && seed.percent > 0
      ? { reviewScoreDesc: '', totalPositive: 0, totalNegative: 0, totalReviews: 0, percent: seed.percent }
      : null)
    setUserTags([])

    const preload = new Image()
    preload.src = urls.headerImage(appid)

    window.steamVault.getStoreReviews(appid)
      .then((res) => {
        if (id !== requestId.current || !res.ok || !res.data) return
        setReviews(res.data)
      })
      .catch(() => {})

    window.steamVault.getUserTags(appid)
      .then((res) => {
        if (id !== requestId.current || !res.ok || !res.data) return
        setUserTags(res.data)
      })
      .catch(() => {})

    try {
      const detailResult = await window.steamVault.getAppDetails(appid, showMedia)
      if (id !== requestId.current) return
      if (detailResult.ok && detailResult.data) {
        const data = detailResult.data
        setDetail(data.headerImage || !seedHeader ? data : { ...data, headerImage: seedHeader })
      }
    } catch {
      // Keep the seed card visible when detail metadata is unavailable.
    }
  }, [showMedia])

  const closeDetail = useCallback(() => {
    requestId.current++
    setDetailAppid(null)
    setDetail(null)
    setDetailSeed(null)
    setReviews(null)
    setUserTags([])
  }, [])

  return {
    detailAppid,
    detail: detail ?? detailSeed,
    reviews,
    userTags,
    openDetail,
    closeDetail,
  }
}
