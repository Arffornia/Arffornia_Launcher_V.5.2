import './splash.css'
import logoUrl from '../../../resources/img/Crafting_Table.png'
import en from '../src/i18n/locales/en.json'
import fr from '../src/i18n/locales/fr.json'
import lineLoop from './media/line.webm'
import lineStill from './media/line.webp'
import smelterLoop from './media/smelter.webm'
import smelterStill from './media/smelter.webp'
import assemblerLoop from './media/assembler.webm'
import assemblerStill from './media/assembler.webp'
import cratesLoop from './media/crates.webm'
import cratesStill from './media/crates.webp'

const params = new URLSearchParams(location.search)
const messages = params.get('lang') === 'fr' ? fr : en
const gameVersion = params.get('mc') || ''
const loaderVersion = params.get('neoforge') || ''

function translate(key) {
  return key.split('.').reduce((node, part) => node?.[part], messages) ?? key
}

const STAGE_LIMIT = 4
const STAGE_TIME_CONSTANT = 2.5
const DYK_PERIOD = 8
const PIPS = [
  'gui.arffornia.loading.pip.java',
  'gui.arffornia.loading.pip.mods',
  'gui.arffornia.loading.pip.content',
  'gui.arffornia.loading.pip.resources',
  'gui.arffornia.loading.pip.ready'
]
const DYK = [
  {
    loop: smelterLoop,
    still: smelterStill,
    name: 'gui.arffornia.machine.smelter',
    text: 'gui.arffornia.loading.dyk.smelter'
  },
  {
    loop: assemblerLoop,
    still: assemblerStill,
    name: 'gui.arffornia.machine.assembler',
    text: 'gui.arffornia.loading.dyk.assembler'
  },
  {
    loop: cratesLoop,
    still: cratesStill,
    name: 'gui.arffornia.machine.deliveries',
    text: 'gui.arffornia.loading.dyk.elevator'
  }
]
const showsStills = matchMedia('(prefers-reduced-motion: reduce)').matches

const fract = (x) => x - Math.floor(x)
function smooth(from, to, x) {
  const u = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

function createPicture(loop, still) {
  if (showsStills) return Object.assign(new Image(), { src: still, alt: '' })
  const video = document.createElement('video')
  return Object.assign(video, { src: loop, poster: still, muted: true, loop: true })
}
function setPlaying(picture, playing) {
  if (showsStills || picture.paused !== playing) return
  if (playing) picture.play().catch(() => {})
  else picture.pause()
}

const scene = createPicture(lineLoop, lineStill)
document.getElementById('scene').appendChild(scene)

const hud = document.getElementById('hud')
hud.innerHTML = `
  <div class="top"><div class="pips"></div></div>
  <div class="bottom">
    <div class="brand"><img alt="" /><div class="stack"><div class="word">ARFFORNIA</div><div class="sub"></div></div></div>
    <div class="status">
      <div class="row"><div class="stage"></div><div class="pct"><span></span><small>%</small></div></div>
      <div class="bar"><i class="fill"></i><i class="head"></i></div>
      <div class="meta"><span class="versions"></span><span class="moj">Mojang Studios</span></div>
    </div>
  </div>
  <div class="dyk"><div class="view"></div><span class="name"></span><div class="txt"><div class="lab"><span class="label"></span><span class="dots"></span></div><p></p></div></div>`

const $ = (selector) => hud.querySelector(selector)
$('.brand img').src = logoUrl
$('.sub').textContent = translate('gui.arffornia.brand.tagline')
$('.stage').textContent = translate('gui.arffornia.loading.stage.boot')
$('.versions').textContent = `Minecraft ${gameVersion} · NeoForge ${loaderVersion}`
$('.dyk .label').textContent = translate('gui.arffornia.loading.dyk.label')
PIPS.forEach((key, i) => {
  if (i) $('.pips').appendChild(Object.assign(document.createElement('i'), { className: 'link' }))
  const pip = document.createElement('div')
  pip.className = i === 0 ? 'pip active' : 'pip'
  pip.innerHTML = '<i class="dia"></i><span></span>'
  pip.querySelector('span').textContent = translate(key)
  $('.pips').appendChild(pip)
})
DYK.forEach(() => {
  const dot = document.createElement('i')
  dot.appendChild(document.createElement('b'))
  $('.dyk .dots').appendChild(dot)
})

const cards = DYK.map((tip) => $('.dyk .view').appendChild(createPicture(tip.loop, tip.still)))
const dots = [...hud.querySelectorAll('.dyk .dots i')]

function fitToWindow() {
  document.documentElement.style.setProperty('--ui', String(innerWidth / 1280))
}
fitToWindow()
addEventListener('resize', fitToWindow)

function drawHud(t) {
  const pct = STAGE_LIMIT * (1 - Math.exp(-t / STAGE_TIME_CONSTANT))
  $('.pct span').textContent = String(Math.floor(pct))
  $('.bar .fill').style.width = `${pct}%`
  $('.bar .fill').style.backgroundPosition = `${(t * 34) % 34}px 0`
  $('.bar .head').style.left = `${pct}%`
  $('.pip.active').style.setProperty('--pulse', (0.55 + 0.45 * Math.sin(t * 5)).toFixed(3))
}

function drawDidYouKnow(t) {
  const n = Math.floor(t / DYK_PERIOD) % DYK.length
  const k = fract(t / DYK_PERIOD)
  const tip = DYK[n]
  const alpha = smooth(0, 0.07, k) * (1 - smooth(0.94, 1, k))
  cards.forEach((card, i) => {
    card.style.opacity = i === n ? alpha.toFixed(3) : '0'
    if (!showsStills) card.style.transform = `scale(${i === n ? 1 + 0.05 * k : 1})`
    setPlaying(card, i === n)
  })
  $('.dyk .name').textContent = translate(tip.name)
  const text = $('.dyk p')
  text.textContent = translate(tip.text)
  text.style.opacity = alpha.toFixed(3)
  dots.forEach((dot, i) => {
    dot.classList.toggle('done', i < n)
    dot.classList.toggle('on', i === n)
    dot.querySelector('b').style.width = `${i === n ? k * 100 : 0}%`
  })
  $('.dyk').style.opacity = smooth(0.3, 0.9, t).toFixed(3)
}

function renderFrame(t) {
  drawHud(t)
  drawDidYouKnow(t)
}

const startedAt = performance.now()
let frameRequest = 0
function loop(now) {
  renderFrame(Math.max(0, (now - startedAt) / 1000))
  frameRequest = requestAnimationFrame(loop)
}
function setRunning(running) {
  cancelAnimationFrame(frameRequest)
  frameRequest = running ? requestAnimationFrame(loop) : 0
  setPlaying(scene, running)
  if (!running) cards.forEach((card) => setPlaying(card, false))
}
document.addEventListener('visibilitychange', () => setRunning(!document.hidden))
document.fonts.ready.then(() => {
  renderFrame(0)
  setRunning(!document.hidden)
})
