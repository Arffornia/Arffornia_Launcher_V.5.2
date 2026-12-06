import kilnWebp from '../assets/hero/kiln.webp'
import kilnMp4 from '../assets/hero/kiln.mp4'
import kilnDayWebp from '../assets/hero/kiln-day.webp'
import kilnDayMp4 from '../assets/hero/kiln-day.mp4'
import beehiveWebp from '../assets/hero/beehive.webp'
import beehiveMp4 from '../assets/hero/beehive.mp4'
import beehiveDayWebp from '../assets/hero/beehive-day.webp'
import beehiveDayMp4 from '../assets/hero/beehive-day.mp4'
import millWebp from '../assets/hero/bg-player1.webp'
import workshopWebp from '../assets/hero/bg-player2.webp'

// pos: where the scene's subject sits, so it lands right of the title
export const SCENES = [
  {
    id: 'kiln',
    pos: '76% 50%',
    dark: { image: kilnWebp, video: kilnMp4 },
    light: { image: kilnDayWebp, video: kilnDayMp4 }
  },
  {
    id: 'beehive',
    pos: '64% 50%',
    dark: { image: beehiveWebp, video: beehiveMp4 },
    light: { image: beehiveDayWebp, video: beehiveDayMp4 }
  },
  { id: 'mill', photo: millWebp },
  { id: 'workshop', photo: workshopWebp }
]

/** Image and optional video of a scene for a theme ('dark' | 'light'). */
export function sceneMedia(scene, theme) {
  if (scene.photo) return { image: scene.photo, video: null }
  return scene[theme] ?? scene.dark
}
