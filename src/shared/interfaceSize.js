// "Interface size" chosen by the player, in percent. It multiplies the scale the launcher already
// takes from the window (src/main/interfaceSize.js).

export const INTERFACE_SIZES = [80, 90, 100, 110, 125, 150]
export const DEFAULT_INTERFACE_SIZE = 100

/** @param {unknown} saved */
export function toInterfaceSize(saved) {
  const size = Number(saved)
  return INTERFACE_SIZES.includes(size) ? size : DEFAULT_INTERFACE_SIZE
}

/**
 * @param {number} size
 * @param {-1 | 1} direction
 */
export function nextInterfaceSize(size, direction) {
  const at = INTERFACE_SIZES.indexOf(toInterfaceSize(size)) + direction
  return INTERFACE_SIZES[Math.min(Math.max(at, 0), INTERFACE_SIZES.length - 1)]
}
