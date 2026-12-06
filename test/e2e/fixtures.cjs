// Mocked responses for every remote endpoint the renderer calls. No real network in E2E.

const zlib = require('zlib')

/** Solid-colour RGBA PNG of the given size (64x64 is a valid Minecraft skin for the 3D viewer). */
function makePng(size) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc32 = (buf) => {
    let c = 0xffffffff
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 4, 0x80)])
  const raw = Buffer.concat(Array.from({ length: size }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const PNG = makePng(64)

const shopItem = (id, name) => ({
  id,
  name,
  real_price: 100 + id,
  promo_price: 50 + id,
  img_url: `https://arffornia.com/images/shop/${id}.png`
})

const players = [
  { name: 'PlayerOne', uuid: '00000000000000000000000000000001', value: 300 },
  { name: 'PlayerTwo', uuid: '00000000000000000000000000000002', value: 200 },
  { name: 'PlayerThree', uuid: '00000000000000000000000000000003', value: 100 }
]

const news = [
  {
    id: 1,
    title: 'News Item',
    excerpt: 'Something happened on the server.',
    image_url: 'https://arffornia.com/images/news/1.webp',
    published_at: '2026-11-29T17:00:00+00:00',
    url: 'https://arffornia.com/news/1'
  }
]

const milestone = (key, graph, stage, title, requires = []) => ({
  key,
  graph,
  stage,
  title: { en: title },
  requires,
  validation: null,
  unlocks: [{ item: `minecraft:${key}`, gate_mode: 'crafting' }],
  source: 'manual'
})

/** A small published model with the real shape of `GET /api/progression/model`. */
const progressionModel = {
  schema_version: 1,
  version: 1,
  status: 'published',
  stages: [
    {
      number: 1,
      name: { en: 'Stage 1' },
      threshold: 0.5,
      module: [{ item: 'minecraft:iron_ingot', count: 100 }]
    },
    {
      number: 2,
      name: { en: 'Stage 2' },
      threshold: 0.8,
      module: [{ item: 'minecraft:gold_ingot', count: 200 }]
    }
  ],
  graphs: [
    { key: 'tutorial', name: { en: 'Tutorial' }, branch: 'neutral', tags: ['tech'] },
    { key: 'create', name: { en: 'Create' }, branch: 'tech', tags: ['tech'] }
  ],
  milestones: [
    milestone('first_power', 'tutorial', 1, 'First power'),
    milestone('first_machine', 'tutorial', 1, 'First machine', ['first_power']),
    milestone('water_wheel', 'create', 1, 'Water wheel'),
    milestone('windmill', 'create', 2, 'Windmill', ['water_wheel'])
  ]
}

/** `GET /api/players/{uuid}/progression/state` of PlayerOne: stage 1, one milestone done. */
const progressionState = {
  open_stage: 1,
  target: null,
  player: { name: 'PlayerOne' },
  completed: [{ key: 'first_power' }],
  stages: [{ number: 1, module: [{ item: 'minecraft:iron_ingot', delivered: 40 }] }]
}

const heatWeek = (week) =>
  Array.from({ length: 7 }, (_, day) =>
    week === 25 && day > 2
      ? null
      : {
          date: new Date(Date.UTC(2026, 5, 8 + week * 7 + day)).toISOString().slice(0, 10),
          level: (week * 7 + day) % 9 === 0 ? 3 : (week + day) % 5 === 0 ? 1 : 0,
          minutes: 45
        }
  )

const badge = (id, category, tier, earned, extra = {}) => ({
  id: `arffornia:${id}`,
  name: `Badge ${id}`,
  description: `Description of ${id}`,
  hint: null,
  category,
  visibility: 'visible',
  masked: false,
  tier,
  level: 1,
  levels: 1,
  series: false,
  points: { bronze: 1, silver: 3, gold: 10, diamond: 25 }[tier],
  icon: `https://arffornia.com/icons/128/minecraft/${id}.png`,
  earned,
  unlocked_at: earned ? '2026-11-20T10:00:00+00:00' : null,
  share: null,
  band: null,
  share_label: null,
  retired: false,
  window: null,
  progress: null,
  next_level: null,
  ...extra
})

/** `GET /api/profile/PlayerOne/overview`: every block of the website profile page. */
const profileOverview = {
  name: 'PlayerOne',
  uuid: '00000000000000000000000000000001',
  roles: [
    { key: 'user', label: 'Player' },
    { key: 'admin', label: 'Admin' }
  ],
  team: { name: 'The Builders' },
  joined_at: '2025-11-13T18:00:00+00:00',
  money: 12500,
  progress_points: 340,
  is_owner: false,
  progress_visible: true,
  presence_visible: true,
  online: true,
  last_seen: '2026-12-05T18:00:00+00:00',
  stage: 2,
  stage_total: 11,
  objective: 'Water wheel',
  streak: {
    day_streak: 3,
    best_streak: 9,
    today_claimed: true,
    week: Array.from({ length: 7 }, (_, i) => ({
      day: i + 1,
      date: `2026-12-0${i + 4}`,
      done: i < 3,
      today: i === 2,
      icon: i === 6 ? 'vkey' : 'crate',
      short: i === 6 ? '+ Vote crate' : '1 lucky box',
      title: '1 × lucky box'
    }))
  },
  keys_waiting: 2,
  heatmap: { weeks: Array.from({ length: 26 }, (_, w) => heatWeek(w)), days_played: 31 },
  module: {
    stage: 2,
    delivered: 120,
    required: 400,
    items: [
      { item: 'minecraft:gold_ingot', count: 200, delivered: 120, name: 'Gold Ingot' },
      { item: 'minecraft:redstone', count: 200, delivered: 0, name: 'Redstone Dust' }
    ]
  },
  next: [
    {
      key: 'create/water_wheel',
      title: 'Water wheel',
      stage: 1,
      item: 'create:water_wheel',
      icon: 'https://arffornia.com/icons/128/create/water_wheel.png',
      items: [{ item: 'minecraft:oak_planks', count: 64, name: 'Oak Planks' }],
      targeted: true
    },
    {
      key: 'create/windmill',
      title: 'Windmill',
      stage: 2,
      item: null,
      icon: null,
      items: [],
      targeted: false
    }
  ],
  recent: [
    {
      type: 'milestone_completed',
      title: 'First power',
      item: 'create:water_wheel',
      item_name: 'Water Wheel',
      icon: 'https://arffornia.com/icons/128/create/water_wheel.png',
      count: null,
      stage: null,
      at: '2026-12-05T10:00:00+00:00'
    },
    {
      type: 'module_delivered',
      title: null,
      item: 'minecraft:gold_ingot',
      item_name: 'Gold Ingot',
      icon: 'https://arffornia.com/icons/128/minecraft/gold_ingot.png',
      count: 64,
      stage: 2,
      at: '2026-12-04T10:00:00+00:00'
    },
    {
      type: 'stage_opened',
      title: null,
      item: null,
      item_name: null,
      icon: null,
      count: null,
      stage: 2,
      at: '2026-12-01T10:00:00+00:00'
    }
  ],
  badges: {
    private: false,
    score: 14,
    earned: 3,
    secrets_left: 1,
    rarity_shown: false,
    rarity_min_eligible: 30,
    categories: {
      tutorial: [
        badge('map', 'tutorial', 'bronze', true),
        badge('compass', 'tutorial', 'silver', true)
      ],
      factory: [
        badge('furnace', 'factory', 'gold', true),
        badge('hopper', 'factory', 'diamond', false, { progress: { value: 40, target: 100 } })
      ],
      fun: [
        badge('cake', 'fun', 'bronze', false, {
          masked: true,
          name: null,
          description: null,
          hint: 'Something sweet'
        })
      ]
    },
    showcase: [
      badge('furnace', 'factory', 'gold', true),
      badge('compass', 'tutorial', 'silver', true)
    ],
    picked: []
  }
}

/** [RegExp on the URL, response] — first match wins. */
const routes = [
  [/arffornia\.com\/api\/shop\/newest\//, { json: [shopItem(1, 'Newest Item')] }],
  [/arffornia\.com\/api\/shop\/sales\//, { json: [shopItem(2, 'Sale Item')] }],
  [/arffornia\.com\/api\/shop\/bestSallers\//, { json: [shopItem(3, 'Best Seller Item')] }],
  [/arffornia\.com\/api\/best_player_point\//, { json: players }],
  [/arffornia\.com\/api\/news\/latest\/\d+/, { json: news }],
  [
    /arffornia\.com\/api\/launcherImages/,
    { json: [{ path: 'https://arffornia.com/images/launcher/1.png' }] }
  ],
  [/arffornia\.com\/api\/profile\/[^/]+\/overview$/, { json: profileOverview }],
  [
    /arffornia\.com\/api\/profile\//,
    {
      json: {
        name: 'PlayerOne',
        uuid: '00000000000000000000000000000001',
        grade: 'citizen',
        day_streak: 3,
        vote_count: 7
      }
    }
  ],
  [
    /api\.mcstatus\.io\//,
    {
      json: {
        online: true,
        players: {
          online: 1,
          max: 100,
          list: [{ uuid: '00000000-0000-0000-0000-000000000001', name_clean: 'PlayerOne' }]
        },
        version: { name_clean: '1.21.1' }
      }
    }
  ],
  [/arffornia\.com\/api\/progression\/model$/, { json: progressionModel }],
  [/arffornia\.com\/api\/players\/[0-9a-f]+\/progression\/state$/, { json: progressionState }],
  [/arffornia\.com\/icons\/manifest\.json$/, { json: { format: 1, items: {} } }],
  [/featuredShaders\.json/, { json: { featured: [] } }],
  [/api\.modrinth\.com\/v2\/search/, { json: { hits: [], total_hits: 0, offset: 0, limit: 20 } }],
  [/api\.modrinth\.com\/v2\//, { json: [] }],
  [/\.(png|jpe?g|webp|gif)(\?|$)|minotar\.net|mineskin\.eu/, { png: true }]
]

/**
 * Install the mocks on a Playwright Page (or BrowserContext). Unknown remote requests are aborted
 * and recorded so a test can assert none happened.
 * @param {import('@playwright/test').Page | import('@playwright/test').BrowserContext} target
 * @returns {Promise<string[]>} live list of unexpected remote URLs
 */
async function mockRemoteEndpoints(target) {
  const unexpected = []
  await target.route(/^https?:\/\//, async (route) => {
    const url = route.request().url()
    const match = routes.find(([re]) => re.test(url))
    if (!match) {
      if (!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url)) unexpected.push(url)
      return route.abort()
    }
    const [, res] = match
    if (res.png) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: cors })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(res.json),
      headers: cors
    })
  })
  return unexpected
}

const cors = { 'access-control-allow-origin': '*' }

module.exports = { mockRemoteEndpoints, profileOverview }
