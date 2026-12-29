import lineWebp from '../assets/hero/line.webp'
import lineMp4 from '../assets/hero/line.mp4'
import lineDayWebp from '../assets/hero/line-day.webp'
import lineDayMp4 from '../assets/hero/line-day.mp4'
import beehiveWebp from '../assets/hero/beehive.webp'
import beehiveMp4 from '../assets/hero/beehive.mp4'
import beehiveDayWebp from '../assets/hero/beehive-day.webp'
import beehiveDayMp4 from '../assets/hero/beehive-day.mp4'
import kilnWebp from '../assets/hero/kiln.webp'
import kilnMp4 from '../assets/hero/kiln.mp4'
import kilnDayWebp from '../assets/hero/kiln-day.webp'
import kilnDayMp4 from '../assets/hero/kiln-day.mp4'
import millWebp from '../assets/hero/bg-player1.webp'
import workshopWebp from '../assets/hero/bg-player2.webp'

const ARFFORNIA_RENDER = {
  en: 'Render by the Arffornia team',
  fr: "Rendu de l'équipe Arffornia"
}

// pos: where the scene's subject sits, so it lands right of the title.
// icon: what the scene shows (js/sceneIcons.js), next to its caption when no player owns it.
// caption: the plaque shown on the home page. owner { name, uuid? } is the player whose base it
// is; leave it out when unknown, credit then names the author instead. No caption, no plaque.
export const SCENES = [
  {
    id: 'line',
    icon: 'gear',
    pos: '76% 50%',
    dark: { image: lineWebp, video: lineMp4 },
    light: { image: lineDayWebp, video: lineDayMp4 },
    caption: {
      credit: ARFFORNIA_RENDER,
      text: {
        en: 'The Smelter turns iron into steel, the Assembler presses it into gears, and the arms pack the crates.',
        fr: 'La Fonderie change le fer en acier, l’Assembleuse en fait des engrenages, et les bras remplissent les caisses.'
      }
    }
  },
  {
    id: 'beehive',
    icon: 'hive',
    pos: '64% 50%',
    dark: { image: beehiveWebp, video: beehiveMp4 },
    light: { image: beehiveDayWebp, video: beehiveDayMp4 },
    caption: {
      credit: ARFFORNIA_RENDER,
      text: {
        en: 'A brick kiln shaped like a beehive, fed by robot arms and conveyor belts.',
        fr: 'Un four en briques en forme de ruche, alimenté par des bras robotisés et des tapis roulants.'
      }
    }
  },
  {
    id: 'kiln',
    icon: 'ingot',
    pos: '76% 50%',
    dark: { image: kilnWebp, video: kilnMp4 },
    light: { image: kilnDayWebp, video: kilnDayMp4 },
    caption: {
      credit: ARFFORNIA_RENDER,
      text: {
        en: 'A rotary kiln and its robot arms: ore comes in on the belts, ingots leave for the chests.',
        fr: 'Un four rotatif et ses bras robotisés : le minerai arrive par les tapis, les lingots repartent vers les coffres.'
      }
    }
  },
  {
    id: 'mill',
    icon: 'windmill',
    photo: millWebp,
    caption: {
      text: {
        en: 'A windmill above the terraced fields, with the village just behind it.',
        fr: 'Un moulin à vent au-dessus des champs en terrasses, avec le village juste derrière.'
      }
    }
  },
  {
    id: 'workshop',
    icon: 'chest',
    photo: workshopWebp,
    caption: {
      text: {
        en: 'A workshop dug into the rock: furnaces, chests and the first machines, lit by torches.',
        fr: 'Un atelier creusé dans la roche : des fours, des coffres et les premières machines, à la lueur des torches.'
      }
    }
  }
]

/** Image and optional video of a scene for a theme ('dark' | 'light'). */
export function sceneMedia(scene, theme) {
  if (scene.photo) return { image: scene.photo, video: null }
  return scene[theme] ?? scene.dark
}
