// modList.lock.json (Arffornia_Provisioning, generated in CI) holds the resolved download of every
// CurseForge and Modrinth entry, so a launch makes no call to their APIs (spec 015 O1). Entries
// missing from the lock, and GitHub releases, still go through Nexus_Mods' live lookup.

const LOCK_SCHEMA = 1
const HASH_LENGTH = { sha1: 40, md5: 32 }

export function lockUrlFor(modListUrl) {
  const url = new URL(modListUrl)
  url.pathname = url.pathname.replace(/\.json$/, '.lock.json')
  return url.href
}

function isValidEntry(entry) {
  if (!entry || typeof entry !== 'object') return false
  const { path, url, hashType, hash } = entry
  const fileName = typeof path === 'string' ? path.slice('mods/'.length) : ''
  return (
    typeof path === 'string' &&
    path.startsWith('mods/') &&
    fileName !== '' &&
    fileName !== '.' &&
    fileName !== '..' &&
    !/[\\/]/.test(fileName) &&
    typeof url === 'string' &&
    url.startsWith('https://') &&
    Object.hasOwn(HASH_LENGTH, hashType) &&
    typeof hash === 'string' &&
    new RegExp(`^[0-9a-f]{${HASH_LENGTH[hashType]}}$`).test(hash)
  )
}

/**
 * Split a mod list into entries the lock already resolves and a smaller mod list left for the
 * live lookup. A lock with another schema, or an invalid entry, counts as missing.
 */
export function splitModList(modList, lock) {
  const files =
    lock?.schema === LOCK_SCHEMA && lock.files && typeof lock.files === 'object' ? lock.files : {}
  const locked = []
  const take = (key, mod) => {
    const entry = Object.hasOwn(files, key) ? files[key] : undefined
    if (isValidEntry(entry)) {
      locked.push({ ...entry, displayName: mod.displayName })
      return true
    }
    return false
  }

  const mods = modList.mods ?? {}
  const remaining = {
    ...modList,
    mods: {
      ...mods,
      curseforge: (mods.curseforge ?? []).filter(
        (m) => !take(`curseforge:${m.projectId}:${m.fileId}`, m)
      ),
      modrinth: (mods.modrinth ?? []).filter((m) => !take(`modrinth:${m.versionId}`, m))
    }
  }
  return { locked, remaining }
}
