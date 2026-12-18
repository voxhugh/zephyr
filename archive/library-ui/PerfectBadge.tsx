import badgeUrl from '../assets/perfect-badge.svg'

/**
 * 完美通关徽章 —— 直接复用 Millennium 成就插件里的官方全成就 SVG（矢量）。
 * 蓝色八角星 + 金色宝石 + 蓝色飘带，与用户截图一致；矢量图任意缩放都清晰，
 * 不会再出现位图放大导致的模糊与边缘参差。
 */
export function PerfectBadge({ size = 20 }: { size?: number }) {
  return (
    <img
      className="perfect-badge-img"
      src={badgeUrl}
      alt="完美通关"
      width={size}
      height={Math.round(size * (118 / 100))}
      draggable={false}
    />
  )
}
