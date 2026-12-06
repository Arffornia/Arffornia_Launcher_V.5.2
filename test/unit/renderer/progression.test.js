import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../src/renderer/src/js/arfforniaApi', () => ({
  NotFoundError: class NotFoundError extends Error {},
  fetchProfileByName: vi.fn(),
  getApiJson: vi.fn()
}))

const { fromApi, iconResolver, nextMilestones } =
  await import('../../../src/renderer/src/js/progression')
const { openingZoom } = await import('../../../src/renderer/src/js/stagesView')

const milestone = (key, stage, title, requires = []) => ({
  key,
  graph: 'g',
  stage,
  title: { en: title, fr: `${title} (fr)` },
  requires,
  unlocks: [{ item: `minecraft:${key}` }]
})

const snapshot = {
  stages: [{ number: 1 }, { number: 2 }],
  milestones: [
    milestone('a', 1, 'Alpha'),
    milestone('b', 1, 'Bravo', ['a']),
    milestone('c', 1, 'Charlie', ['b']),
    milestone('d', 2, 'Delta')
  ]
}

describe('fromApi', () => {
  it('keeps the deliveries of the open stage only', () => {
    const state = fromApi({
      open_stage: 2,
      completed: [{ key: 'a' }],
      stages: [
        { number: 1, module: [{ item: 'x:one', delivered: 9 }] },
        { number: 2, module: [{ item: 'x:two', delivered: 3 }] }
      ]
    })

    expect(state).toEqual({
      done: ['a'],
      open_stage: 2,
      deliveries: [{ item: 'x:two', delivered: 3 }]
    })
  })
})

describe('iconResolver', () => {
  it('builds the bucket URL of an item with its cache-busting hash', () => {
    const icon = iconResolver({ items: { 'create:water_wheel': 'abc' } }, 'https://site/icons/128/')

    expect(icon('create:water_wheel')).toBe('https://site/icons/128/create/water_wheel.png?v=abc')
  })

  it('answers null for an item without a render', () => {
    expect(iconResolver({ items: {} }, 'https://site/')('create:cog')).toBeNull()
  })
})

describe('nextMilestones', () => {
  it('lists only what the player can do now, in the UI language', () => {
    const next = nextMilestones(snapshot, { done: ['a'], open_stage: 1 }, 'fr')

    expect(next.map((m) => m.title)).toEqual(['Bravo (fr)'])
  })
})

describe('openingZoom', () => {
  it.each([
    [800, 0.8],
    [1150, 1],
    [3000, 1]
  ])('keeps captions readable at %i px wide', (width, zoom) => {
    expect(openingZoom(width)).toBeCloseTo(zoom)
  })
})
