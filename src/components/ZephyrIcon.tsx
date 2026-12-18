/**
 * Zephyr（疾风）品牌标记 — 白底黑块侧脸成品图，全尺寸统一使用。
 */
export function ZephyrIcon({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <img
      src="./favicon.png"
      width={size}
      height={size}
      className={className}
      alt="Zephyr"
      draggable={false}
    />
  )
}
