// The Paliers page: a player's progression state from the website API, joined with the published
// model for names and unlocks. Read-only.
import { localized } from '../i18n/localized'

const STATE_ORDER = { available: 0, done: 1, locked: 2 }

/**
 * "create:water_wheel" -> "Water Wheel": the fallback name of an item without a translation.
 * @param {string} item
 * @returns {string}
 */
export function itemLabel(item) {
  const path = String(item ?? '')
    .split(':')
    .pop()
  return path
    .split(/[_/]/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * Item id -> image URL, from the website's stage view (`first_unlock_item_id` /
 * `first_unlock_image_url`). Only https URLs are kept.
 * @param {{ milestones?: Array<Record<string, unknown>> } | null | undefined} playerStages
 * @returns {Record<string, string>}
 */
export function unlockImages(playerStages) {
  const images = {}
  for (const m of playerStages?.milestones ?? []) {
    const item = m?.first_unlock_item_id
    const url = m?.first_unlock_image_url
    if (typeof item === 'string' && typeof url === 'string' && url.startsWith('https://')) {
      images[item] = url
    }
  }
  return images
}

/**
 * @param {object} args
 * @param {{ stages: Array, milestones: Array }} args.model `progression/model`
 * @param {{ open_stage: number, completed: Array<{key: string}>, stages: Array, next: string[] }} args.state
 *   `players/{uuid}/progression/state`
 * @param {Record<string, string>} [args.images] item id -> image URL
 * @param {string} [args.locale]
 */
export function buildProgression({ model, state, images = {}, locale = 'en' }) {
  const done = new Set((state.completed ?? []).map((c) => c.key))
  const available = new Set(state.next ?? [])
  const openStage = Number(state.open_stage) || 1
  const stageNames = new Map((model.stages ?? []).map((s) => [s.number, s.name]))

  const milestones = (model.milestones ?? []).map((m) => {
    const item = m.unlocks?.find((u) => typeof u?.item === 'string')?.item ?? null
    return {
      key: m.key,
      stage: m.stage,
      title: localized(m.title, locale) || itemLabel(item ?? m.key),
      description: localized(m.description, locale),
      unlock: item ? { item, label: itemLabel(item), image: images[item] ?? null } : null,
      unlockCount: m.unlocks?.length ?? 0,
      state: done.has(m.key) ? 'done' : available.has(m.key) ? 'available' : 'locked'
    }
  })
  const byKey = new Map(milestones.map((m) => [m.key, m]))

  const stages = (state.stages ?? []).map((s) => {
    const total = Number(s.total) || 0
    const doneCount = Number(s.done) || 0
    const threshold = Number(s.threshold) || 0
    const needed = Math.ceil(threshold * total)
    return {
      number: s.number,
      name: localized(stageNames.get(s.number), locale),
      status: s.number < openStage ? 'done' : s.number === openStage ? 'current' : 'locked',
      done: doneCount,
      total,
      ratio: total ? doneCount / total : 0,
      threshold,
      remaining: Math.max(0, needed - doneCount),
      module: (s.module ?? []).map((entry) => ({
        item: entry.item,
        label: itemLabel(entry.item),
        image: images[entry.item] ?? null,
        count: Number(entry.count) || 0,
        delivered: Number(entry.delivered) || 0
      })),
      moduleDone: !!s.module_done,
      milestones: milestones
        .filter((m) => m.stage === s.number)
        .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state])
    }
  })

  return {
    openStage,
    stageCount: stages.length,
    completed: done.size,
    totalMilestones: milestones.length,
    current: stages.find((s) => s.number === openStage) ?? stages[0] ?? null,
    stages,
    next: (state.next ?? []).map((key) => byKey.get(key)).filter(Boolean)
  }
}
