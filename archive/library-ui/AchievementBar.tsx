import type { CSSProperties } from 'react'
import { achievementTier } from '../lib/format'

interface Props {
  percent: number | null
  total: number
  unlocked?: number
  compact?: boolean
}

/**
 * 成就完成度进度条 —— 复刻 Millennium「成就收藏册」插件的视觉语言：
 *  - 深色轨道 + 渐变填充 + 3px 亮白光锋收尾
 *  - 100% 满成就：青柠→青星尘常驻 + 柔和扫光（Millennium 荣誉色）
 *  - 90%+ 准完美：暖金光锋
 *  - 悬停唤醒星尘与流光
 */
export function AchievementBar({ percent, total, unlocked, compact = false }: Props) {
  const tier = achievementTier(percent, total)
  const pct = percent ?? 0
  const isPerfect = tier === 'base100'
  const dim = tier === 'none'

  // 星尘粒子（满成就时常驻漂动）
  const stars = isPerfect
    ? Array.from({ length: compact ? 5 : 8 }, (_, i) => ({
        left: `${8 + i * 12}%`,
        delay: `${(i * 0.6) % 3}s`,
        dur: `${3.2 + (i % 3) * 0.7}s`,
        scale: 0.7 + (i % 3) * 0.18,
      }))
    : []

  return (
    <div
      className={`ach-bar tier-${tier} ${compact ? 'compact' : ''}`}
      data-ac-pct={pct}
      data-ac-tier={tier}
      title={`${unlocked ?? '—'} / ${total} 成就 · ${pct}%`}
    >
      <div className="ach-track">
        <div className="ach-fill" style={{ width: `${pct}%` }}>
          {!dim && !isPerfect && <div className="ach-sweep" />}
          {isPerfect && (
            <>
              <div className="ach-sweep perfect" />
              <div className="ach-stars">
                {stars.map((s, i) => (
                  <span
                    key={i}
                    className="ach-star"
                    style={{ left: s.left, animationDelay: s.delay, animationDuration: s.dur, '--sb': s.scale } as CSSProperties}
                  >
                    <i />
                  </span>
                ))}
              </div>
            </>
          )}
          {!dim && <div className="ach-tip" />}
        </div>
      </div>
      <div className="ach-meta">
        <span className="ach-percent">{pct}%</span>
        {!compact && <span className="ach-count">{unlocked ?? '—'}/{total} 成就</span>}
      </div>
    </div>
  )
}
