// Players do not know hostnames: the UI names a remote service by what it does. The hostname stays
// in the logs. Pure module, imported by the renderer.

const HOST_LABELS = [
  ['azul.com', 'java'],
  ['arffornia.com', 'website'],
  ['live.com', 'microsoft'],
  ['microsoftonline.com', 'microsoft'],
  ['xboxlive.com', 'microsoft'],
  ['microsoft.com', 'microsoft'],
  ['mojang.com', 'minecraft'],
  ['minecraft.net', 'minecraft'],
  ['minecraftservices.com', 'minecraft'],
  ['neoforged.net', 'mod_loader'],
  ['github.com', 'mods'],
  ['githubusercontent.com', 'mods'],
  ['forgecdn.net', 'mods'],
  ['cdn.modrinth.com', 'mods'],
  ['modrinth.com', 'shaders'],
  ['mcstatus.io', 'status'],
  ['minotar.net', 'skins'],
  ['mineskin.eu', 'skins']
]

/**
 * i18n key (under `hosts.`) of the player-facing name of a host; `unknown` for any other host.
 * @param {string | null | undefined} host
 * @returns {string}
 */
export function hostLabelKey(host) {
  const name = String(host ?? '').toLowerCase()
  const match = HOST_LABELS.find(([domain]) => name === domain || name.endsWith(`.${domain}`))
  return `hosts.${match ? match[1] : 'unknown'}`
}
