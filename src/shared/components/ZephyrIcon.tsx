/**
 * Zephyr brand mark — transparent by default, opaque variant for the topbar link.
 */
export function ZephyrIcon({ size = 24, src = './favicon.png', className }: {
  size?: number
  src?: string
  className?: string
}) {
  return (
    <img
      src={src}
      width={size}
      height={size}
      className={className}
      alt="Zephyr"
      draggable={false}
    />
  )
}
