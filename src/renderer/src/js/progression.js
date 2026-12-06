// Data of the Paliers page, the launcher's copy of the website's progression-data.ts and
// progression-icons.ts: the published model with its layout, the player's state and the item icons.
import { NotFoundError, fetchProfileByName, getApiJson } from './arfforniaApi'
import { currentEnvironment } from './environment'
import { nodeStates, stageProgress, moduleProgress } from '../vendor/progression-graph/state.ts'

export { stageProgress, moduleProgress }

/**
 * `GET /api/players/{uuid}/progression/state` -> the viewer's player state.
 * @param {{ open_stage: number, player?: { name: string }, completed: Array<{ key: string }>,
 *   stages: Array<{ number: number, module: Array<{ item: string, delivered: number }> }> }} state
 */
export function fromApi(state) {
  const open = state.stages.find((s) => s.number === state.open_stage)
  return {
    ...(state.player ? { player: { name: state.player.name } } : {}),
    done: state.completed.map((c) => c.key),
    open_stage: state.open_stage,
    deliveries: (open?.module ?? []).map((m) => ({ item: m.item, delivered: m.delivered }))
  }
}

/**
 * The item-icons bucket manifest (`{ items: { "ns:path": hash } }`) -> URL of an item's 3D render.
 * No render: null, so the viewer tries the milestone's next item, then its own fallback.
 */
export function iconResolver(index, base) {
  return (item) => {
    const hash = index?.items?.[item]
    if (!hash) return null
    const [ns, path] = item.split(':', 2)
    return `${base}${encodeURIComponent(ns)}/${path.split('/').map(encodeURIComponent).join('/')}.png?v=${hash}`
  }
}

// Bump the suffix when the vendored layout.ts changes, like the website does.
const layoutKey = (version) => `arffornia.progression.layout.v${version}.2`

/** Published snapshots carry no layout yet: computed once per model version and kept locally. */
export async function withLayout(snapshot) {
  if (snapshot.layout) return snapshot
  const key = layoutKey(snapshot.version)
  try {
    const cached = localStorage.getItem(key)
    if (cached) return { ...snapshot, layout: JSON.parse(cached) }
  } catch {
    // Storage unavailable or a corrupt entry: compute it below.
  }
  const { computeLayout } = await import('../vendor/progression-graph/layout.ts')
  const layout = await computeLayout(snapshot)
  try {
    localStorage.setItem(key, JSON.stringify(layout))
  } catch {
    // Quota: only a cache.
  }
  return { ...snapshot, layout }
}

let modelRequest = null

/** The published model with its layout. Large: fetched once per session. */
export function loadModel() {
  modelRequest ??= getApiJson('progression/model', 'the progression model')
    .then(withLayout)
    .catch((err) => {
      modelRequest = null
      throw err
    })
  return modelRequest
}

let iconsRequest = null

/** Item id -> icon URL; no icons (never a failure of the page) when the manifest is unreachable. */
export function loadIcons() {
  const website = currentEnvironment().website
  iconsRequest ??= fetch(`${website}/icons/manifest.json`, {
    headers: { Accept: 'application/json' }
  })
    .then((r) => (r.ok ? r.json() : { items: {} }))
    .catch(() => ({ items: {} }))
    .then((index) => iconResolver(index, `${website}/icons/128/`))
  return iconsRequest
}

/**
 * A player's state, or null when the player or the progression does not exist yet (or is private,
 * which the API answers the same way).
 * @returns {Promise<{ state: object, target: string | null } | null>}
 */
export async function loadPlayerState(name) {
  try {
    const profile = await fetchProfileByName(name)
    if (!profile?.uuid) return null
    const raw = await getApiJson(
      `players/${encodeURIComponent(profile.uuid)}/progression/state`,
      'the player progression state'
    )
    return { state: fromApi(raw), target: raw.target ?? null }
  } catch (err) {
    if (err instanceof NotFoundError) return null
    throw err
  }
}

/** What the player can do now: the available milestones, by stage then title. */
export function nextMilestones(snapshot, state, locale) {
  const states = nodeStates(snapshot, state)
  const title = (m) => (locale === 'fr' ? m.title.fr : undefined) ?? m.title.en
  return snapshot.milestones
    .filter((m) => states.get(m.key) === 'available')
    .map((m) => ({ key: m.key, stage: m.stage, title: title(m), item: m.unlocks?.[0]?.item }))
    .sort((a, b) => a.stage - b.stage || a.title.localeCompare(b.title))
}
