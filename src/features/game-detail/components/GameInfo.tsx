import { Tag, Calendar, Building2, ThumbsUp } from 'lucide-react'
import type { AppDetails } from '../../../types'

interface Props {
  detail: AppDetails
  userTags: string[]
}

export function GameInfo({ detail, userTags }: Props) {
  const tags = userTags.length > 0 ? userTags : detail.genres
  return (
    <>
      <p className="detail-desc" title={detail.shortDescription}>{detail.shortDescription || '暂无简介'}</p>
      <div className="detail-info-grid">
        <div className="info-item"><Calendar size={15} /><div><label>发行日期</label><span>{detail.releaseDate || '—'}</span></div></div>
        <div className="info-item"><Building2 size={15} /><div><label>开发商</label><span>{detail.developers.join(', ') || '—'}</span></div></div>
        <div className="info-item"><Tag size={15} /><div><label>成就</label><span>{detail.achievementsTotal > 0 ? `${detail.achievementsTotal} 项` : '—'}</span></div></div>
        <div className="info-item"><ThumbsUp size={15} /><div><label>媒体评分</label><span>{detail.metascore ? `${detail.metascore} / 100` : '—'}</span></div></div>
      </div>
      <div className="tags-section">
        <h3><Tag size={15} /> 玩家标签</h3>
        <div className="tags">
          {tags.length > 0
            ? tags.map((tag) => <span key={tag} className="tag">{tag}</span>)
            : <span className="tag tag-placeholder">—</span>}
        </div>
      </div>
    </>
  )
}
