// Defaults of the player settings that both processes need. Pure constants.

/** Java heap when the player never chose one, in GB; also the "recommended" choice in Settings. */
export const DEFAULT_RAM_GB = 6

/** Under this heap, the player is told that the pack may be slow or close by itself. */
export const COMFORTABLE_RAM_GB = 4

// On/off settings are saved as 'on' / 'off': NexusSaver.load answers '' for a falsy value, so a
// saved `false` would read back as "never set".
export const FLAG_VALUES = ['on', 'off']

/** @param {boolean} on */
export const toFlag = (on) => (on ? 'on' : 'off')

/**
 * @param {unknown} saved value read back from the settings file
 * @param {boolean} fallback when nothing (or something else) is saved
 */
export const fromFlag = (saved, fallback) =>
  saved === 'on' ? true : saved === 'off' ? false : fallback
