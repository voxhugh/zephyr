import { useState } from 'react'
import { Images, Video, Play, X } from 'lucide-react'
import type { AppDetails } from '../../../types'

interface Props {
  detail: AppDetails
  showMedia: boolean
}

export function GameMedia({ detail, showMedia }: Props) {
  const [mediaTab, setMediaTab] = useState<'screenshots' | 'videos'>('screenshots')
  const [lightbox, setLightbox] = useState<string | null>(null)
  const activeTab = mediaTab === 'screenshots' && detail.screenshots.length === 0 ? 'videos' : mediaTab

  if (!showMedia || (detail.screenshots.length === 0 && detail.movies.length === 0)) return null

  return (
    <>
      <div className="media-section">
        <div className="media-tabs">
          {detail.screenshots.length > 0 && (
            <button className={activeTab === 'screenshots' ? 'active' : ''} onClick={() => setMediaTab('screenshots')}>
              <Images size={15} /> 截图 ({detail.screenshots.length})
            </button>
          )}
          {detail.movies.length > 0 && (
            <button className={activeTab === 'videos' ? 'active' : ''} onClick={() => setMediaTab('videos')}>
              <Video size={15} /> 视频 ({detail.movies.length})
            </button>
          )}
        </div>
        {activeTab === 'screenshots' && (
          <div className="media-grid">
            {detail.screenshots.slice(0, 8).map((src, i) => (
              <button key={i} className="shot" onClick={() => setLightbox(src)}>
                <img src={src} alt={`截图 ${i + 1}`} loading="lazy" />
              </button>
            ))}
          </div>
        )}
        {activeTab === 'videos' && (
          <div className="media-grid">
            {detail.movies.map((movie) => (
              <div key={movie.id} className="video-card">
                {movie.mp4 ? (
                  <video src={movie.mp4} poster={movie.thumbnail} controls preload="none" />
                ) : (
                  <img src={movie.thumbnail} alt={movie.name} />
                )}
                <span className="video-name"><Play size={12} fill="currentColor" /> {movie.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="预览" onClick={(event) => event.stopPropagation()} />
          <button onClick={() => setLightbox(null)}><X size={24} /></button>
        </div>
      )}
    </>
  )
}
