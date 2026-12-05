import { describe, expect, it } from 'vitest'
import { buildProgression, itemLabel, unlockImages } from '../../../src/renderer/src/js/progression'

// Shapes copied from the website API (progression/model, players/{uuid}/progression/state).
const model = {
  stages: [
    { number: 1, name: { en: 'Stage 1' }, threshold: 0.8, module: [] },
    { number: 2, name: { en: 'Stage 2' }, threshold: 0.8, module: [] },
    { number: 3, name: { en: 'Stage 3' }, threshold: 0.8, module: [] }
  ],
  milestones: [
    {
      key: 'tutorial/first_power',
      stage: 1,
      title: { en: 'First power', fr: 'Première énergie' },
      requires: [],
      unlocks: [{ item: 'create:water_wheel' }]
    },
    { key: 'tech/a', stage: 2, title: { en: 'A' }, requires: [], unlocks: [{ item: 'mod:a_b' }] },
    { key: 'tech/b', stage: 2, title: { en: 'B' }, requires: ['tech/a'], unlocks: [] },
    { key: 'tech/c', stage: 2, title: { en: 'C' }, requires: ['tech/b'], unlocks: [] },
    { key: 'tech/d', stage: 3, title: { en: 'D' }, requires: [], unlocks: [] }
  ]
}
const state = {
  open_stage: 2,
  completed: [{ key: 'tutorial/first_power' }, { key: 'tech/a' }],
  stages: [
    { number: 1, open: true, done: 1, total: 1, threshold: 0.8, module: [], module_done: true },
    {
      number: 2,
      open: true,
      done: 1,
      total: 3,
      threshold: 0.8,
      module: [{ item: 'arffornia:drive_core', count: 500, delivered: 120 }],
      module_done: false
    },
    { number: 3, open: false, done: 0, total: 1, threshold: 0.8, module: [], module_done: true }
  ],
  next: ['tech/b']
}

describe('progression view', () => {
  it('marks stages before the open one done, the open one current, the rest locked', () => {
    const view = buildProgression({ model, state })

    expect(view.stages.map((s) => s.status)).toEqual(['done', 'current', 'locked'])
  })

  it('gives each milestone its state, available ones first', () => {
    const view = buildProgression({ model, state })

    expect(view.current.milestones.map((m) => [m.key, m.state])).toEqual([
      ['tech/b', 'available'],
      ['tech/a', 'done'],
      ['tech/c', 'locked']
    ])
  })

  it('counts the milestones left to reach the stage threshold', () => {
    const view = buildProgression({ model, state })

    expect(view.current.remaining).toBe(2)
  })

  it('uses the UI language for titles, English otherwise', () => {
    const view = buildProgression({ model, state, locale: 'fr' })

    expect(view.stages[0].milestones[0].title).toBe('Première énergie')
    expect(view.stages[1].milestones[1].title).toBe('A')
  })

  it('lists the next unlocks with the item image when the website has one', () => {
    const images = unlockImages({
      milestones: [
        {
          first_unlock_item_id: 'mod:a_b',
          first_unlock_image_url: 'https://arffornia.com/a.png'
        },
        { first_unlock_item_id: 'mod:x', first_unlock_image_url: 'http://evil.test/x.png' }
      ]
    })

    const view = buildProgression({ model, state: { ...state, next: ['tech/a'] }, images })

    expect(view.next[0].unlock).toEqual({
      item: 'mod:a_b',
      label: 'A B',
      image: 'https://arffornia.com/a.png'
    })
    expect(images['mod:x']).toBeUndefined()
  })

  it('reads the stage delivery', () => {
    const view = buildProgression({ model, state })

    expect(view.current.module[0]).toMatchObject({
      label: 'Drive Core',
      count: 500,
      delivered: 120
    })
  })
})

describe('itemLabel', () => {
  it.each([
    ['create:water_wheel', 'Water Wheel'],
    ['mekanism:tier/basic_bin', 'Tier Basic Bin'],
    ['', '']
  ])('turns %s into %s', (item, label) => {
    expect(itemLabel(item)).toBe(label)
  })
})
