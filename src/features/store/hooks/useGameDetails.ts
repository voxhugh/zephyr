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
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [userTags, setUserTags] = useState<string[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const requestId = useRef(0)

  const openDetail = useCallback(async (appid: number, seed?: CardItem, seedHasHeader = false) => {
    const id = ++requestId.current
    const seedHeader = seedHasHeader && seed ? seed.image : ''
    setDetailAppid(appid)
    setDetail(null)
    setDetailSeed(seed ? seedToDetails(appid, seed, seedHasHeader) : null)
    setReviews(null)
    setReviewsLoading(true)
    setUserTags([])
    setDetailLoading(true)

    const preload = new Image()
    preload.src = urls.headerImage(appid)

    const reviewsRequest = window.steamVault.getStoreReviews(appid)
      .then((res) => {
        if (id !== requestId.current || !res.ok || !res.data) return
        setReviews(res.data)
      })
      .catch(() => {})
      .finally(() => {
        if (id === requestId.current) setReviewsLoading(false)
      })

    window.steamVault.getUserTags(appid)
      .then((res) => {
        if (id === requestId.current && res.ok && res.data) setUserTags(res.data)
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
    } finally {
      if (id === requestId.current) setDetailLoading(false)
    }

    await reviewsRequest
  }, [showMedia])

  const closeDetail = useCallback(() => {
    requestId.current++
    setDetailAppid(null)
    setDetail(null)
    setDetailSeed(null)
    setReviews(null)
    setReviewsLoading(false)
    setUserTags([])
    setDetailLoading(false)
  }, [])

  return {
    detailAppid,
    detail: detail ?? detailSeed,
    reviews,
    reviewsLoading,
    userTags,
    detailLoading,
    openDetail,
    closeDetail,
  }
}
