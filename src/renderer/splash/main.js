import './splash.css'
import en from '../src/i18n/locales/en.json'
import fr from '../src/i18n/locales/fr.json'
import brand from './media/brand.png'
import line from './media/line.webp'
import beehive from './media/beehive.webp'
import mill from './media/mill.webp'
import cave from './media/cave.webp'

const PLACES = { line, beehive, mill, cave }
const WINDOW_WIDTH = 854
const LINE_MAX_WIDTH = 760
// The game's bar starts at 4 % and never goes back.
const BAR_LIMIT = 0.04
const BAR_TIME_CONSTANT = 2.5

const params = new URLSearchParams(location.search)
const texts = (params.get('lang') === 'fr' ? fr : en).gui.arffornia
const $ = (id) => document.getElementById(id)

$('place').src = PLACES[params.get('place')] ?? line
$('brand').src = brand
$('eyebrow').textContent = texts.brand.eyebrow
$('line').textContent = params.get('line') || texts.title.tagline
$('stage').textContent = texts.loading.stage.boot
$('disclaimer').textContent = texts.title.disclaimer

function fitToWindow() {
  document.documentElement.style.setProperty('--ui', String(innerWidth / WINDOW_WIDTH))
}
fitToWindow()
addEventListener('resize', fitToWindow)

const fill = $('bar').firstElementChild
const startedAt = performance.now()
function drawBar(now) {
  const seconds = Math.max(0, now - startedAt) / 1000
  fill.style.width = `${100 * BAR_LIMIT * (1 - Math.exp(-seconds / BAR_TIME_CONSTANT))}%`
  requestAnimationFrame(drawBar)
}
requestAnimationFrame(drawBar)

document.fonts.load("500 14px 'Chakra Petch'").then(() => {
  $('line').classList.toggle('is-long', $('line').offsetWidth > LINE_MAX_WIDTH)
})
