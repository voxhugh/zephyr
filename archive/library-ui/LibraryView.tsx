import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Library as LibraryIcon, Loader2, RefreshCw, Trophy, Clock3, Gamepad2,
  Award, Search, AlertCircle, Settings2, Target,
} from 'lucide-react'
import type { OwnedGame, AchievementInfo, PlayerSummary, Settings } from '../types'
import { formatPlaytime, formatHours } from '../lib/format'
import { PerfectBadge } from './PerfectBadge'

interface Props {
  settings: Settings
  onOpenSettings: () => void
}

type SortMode = 'playtime' | 'achievement' | 'name'

export function LibraryView({ settings, onOpenSettings }: Props) {
  const [loading, setLoading] = useState(false)
  const [games, setGames] = useState<OwnedGame[]>([])
  const [achievements, setAchievements] = useState<Record<number, AchievementInfo>>({})
  const [profile, setProfile] = useState<PlayerSummary | null>(null)
  const [error, setError] = useState('')
  const [libState, setLibState] = useState<{ fromCache: boolean; stale: boolean }>({ fromCache: false, stale: false })
  const [sort, setSort] = useState<SortMode>('playtime')
  const [filter, setFilter] = useState('')
  const [onlyPerfect, setOnlyPerfect] = useState(false)

  const configured = !!(settings.steamId && settings.apiKey)

  /**
   * 磁盘缓存由主进程统一管理：冷启动/切 tab 命中缓存零网络；
   * force=true（点刷新）走增量——只补新增及游玩时长变化的游戏成就。
   */
  const load = useCallback(async (force = false) => {
    if (!configured) return
    setLoading(true)
    setError('')
    const res = await window.steamVault.getLibrary(force)
    setLoading(false)
    if (!res.ok || !res.data) {
      setError(res.error || '无法获取库存')
      return
    }
    const d = res.data
    setGames(d.games)
    setAchievements(d.achievements)
    setProfile(d.profile ?? null)
    setLibState({ fromCache: !!d.fromCache, stale: !!d.stale })
    if (d.stale) setError('网络不可用，当前显示上次缓存的数据')
  }, [configured])

  useEffect(() => { if (configured) load() }, [configured, load])

  const stats = useMemo(() => {
    const totalMinutes = games.reduce((s, g) => s + g.playtimeMinutes, 0)
    const played = games.filter((g) => g.playtimeMinutes > 0).length
    const achGames = Object.values(achievements).filter((a) => a.total > 0)
    const perfect = achGames.filter((a) => a.percent >= 100).length
    const avgAch = achGames.length
      ? Math.round(achGames.reduce((s, a) => s + a.percent, 0) / achGames.length)
      : 0
    return { totalMinutes, played, perfect, achGames: achGames.length, avgAch }
  }, [games, achievements])

  const visible = useMemo(() => {
    let list = games
    if (filter.trim()) {
      const q = filter.trim().toLowerCase()
      list = list.filter((g) => g.name.toLowerCase().includes(q))
    }
    if (onlyPerfect) {
      list = list.filter((g) => (achievements[g.appid]?.percent ?? 0) >= 100 && (achievements[g.appid]?.total ?? 0) > 0)
    }
    const arr = [...list]
    if (sort === 'playtime') arr.sort((a, b) => b.playtimeMinutes - a.playtimeMinutes)
    else if (sort === 'name') arr.sort((a, b) => a.name.localeCompare(b.name))
    else arr.sort((a, b) => (achievements[b.appid]?.percent ?? -1) - (achievements[a.appid]?.percent ?? -1))
    return arr
  }, [games, filter, onlyPerfect, sort, achievements])

  if (!configured) {
    return (
      <div className="view library-view">
        <div className="view-head">
          <div className="head-title">
            <div className="head-icon library"><LibraryIcon size={22} /></div>
            <div><h1>游戏库</h1></div>
          </div>
        </div>
        <div className="need-setup glass">
          <div className="setup-illustration"><Settings2 size={40} /></div>
          <h2>先连接你的 Steam 账号</h2>
          <p>游戏库与成就来自 Steam Web API，需要填写 Steam ID 和个人 API Key。</p>
          <button className="primary-btn" onClick={onOpenSettings}>前往设置 <Settings2 size={15} /></button>
        </div>
      </div>
    )
  }

  return (
    <div className="view library-view">
      <div className="view-head library-head">
        <div className="head-title">
          <div className="head-icon library"><LibraryIcon size={22} /></div>
          <div className="library-heading">
            <h1>游戏库</h1>
            {profile && (
              <div className="profile-line">
                <img src={profile.avatar} alt="" className="profile-avatar" />
                <span className="profile-name">{profile.personaname}</span>
                <span className="profile-count">{games.length}</span>
              </div>
            )}
          </div>
        </div>
        <button className="refresh-btn" onClick={() => load(true)} disabled={loading} title="增量更新：只同步新增和游玩时长变化的游戏成就">
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {error && (
        <div className="error-banner"><AlertCircle size={17} /><span>{error}</span></div>
      )}

      {/* 精简统计 */}
      <div className="stats-row">
        <StatCard icon={<Gamepad2 size={19} />} label="游戏" value={String(games.length)} tone="blue" />
        <StatCard icon={<Clock3 size={19} />} label="时长" value={`${formatHours(stats.totalMinutes)}h`} tone="cyan" />
        <StatCard icon={<Trophy size={19} />} label="完美" value={String(stats.perfect)} tone="gold" />
        <StatCard icon={<Target size={19} />} label="成就" value={`${stats.avgAch}%`} tone="purple" />
      </div>

      {loading && (
        <div className="loading-strip">
          <Loader2 size={15} className="spin" />
          <span>正在增量同步库存与成就…</span>
          <div className="loading-bar"><div style={{ width: '35%' }} /></div>
        </div>
      )}
      {!loading && libState.fromCache && !libState.stale && (
        <div className="cache-note">已加载本地缓存 · 点右上角刷新可增量更新</div>
      )}

      {/* 工具栏 */}
      <div className="lib-toolbar">
        <div className="lib-search">
          <Search size={15} />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="筛选游戏…" />
        </div>
        <div className="sort-group">
          {([['playtime', '按时长'], ['achievement', '按成就'], ['name', '按名称']] as [SortMode, string][]).map(([m, label]) => (
            <button key={m} className={sort === m ? 'active' : ''} onClick={() => setSort(m)}>{label}</button>
          ))}
        </div>
        <button className={`perfect-filter ${onlyPerfect ? 'active' : ''}`} onClick={() => setOnlyPerfect(!onlyPerfect)} title="仅显示完美通关">
          <Award size={14} />
        </button>
      </div>

      {/* 游戏列表 */}
      {visible.length === 0 && !loading ? (
        <div className="empty-state"><div className="empty-emoji">🎮</div><p>没有符合条件的游戏</p></div>
      ) : (
        <div className="lib-grid">
          {visible.map((g) => {
            const a = achievements[g.appid]
            const isPerfect = a && a.total > 0 && a.percent >= 100
            return (
              <div key={g.appid} className={`lib-card glass ${isPerfect ? 'perfect-card' : ''}`}>
                <div className="lib-card-cover">
                  <img src={g.headerUrl} alt={g.name} loading="lazy" />
                  {isPerfect && <div className="perfect-sheen" />}
                  {isPerfect && (
                    <div className="perfect-seal" title="完美通关 · 100% 成就">
                      <PerfectBadge size={20} />
                    </div>
                  )}
                  {/* 轻量信息层：叠在封面底部，只保留名称与两项关键统计 */}
                  <div className="lib-card-overlay">
                    <h3 title={g.name}>{g.name}</h3>
                    <div className="lib-card-stats">
                      <span className="playtime"><Clock3 size={11} /> {formatPlaytime(g.playtimeMinutes)}</span>
                      {a && a.total > 0 && (
                        <span className={`ach-dot ${isPerfect ? 'gold' : ''}`}>
                          <Trophy size={11} /> {a.unlocked}/{a.total}
                        </span>
                      )}
                    </div>
                  </div>
                  {/* 成就进度：贴底的极细进度线，100% 保留青柠荣誉色 */}
                  {a && a.total > 0 && (
                    <div className={`lib-card-achline ${isPerfect ? 'perfect' : ''}`}>
                      <div style={{ width: `${a.percent}%` }} />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StatCard({ icon, label, value, tone }: {
  icon: ReactNode; label: string; value: string; tone: string
}) {
  return (
    <div className={`stat-card glass tone-${tone}`}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-content">
        <label>{label}</label>
        <div className="stat-value">{value}</div>
      </div>
    </div>
  )
}
