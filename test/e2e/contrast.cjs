// WCAG contrast of every visible text of the window against the pixels really painted behind it. Same method as
// Arffornia_Website e2e/tests/contrast.ts: the text is read from the DOM, then hidden, and the window is photographed.

const HIDE_TEXT = `*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important;
  text-shadow: none !important; transition: none !important; caret-color: transparent !important; }
  ::placeholder { color: transparent !important; }
  text, tspan { fill: transparent !important; }
  [data-contrast-clip] { background-image: none !important; }`

function collectTexts(within) {
  const channels = (color) => {
    const parts = (color.match(/[\d.]+/g) ?? []).map(Number)
    const scale = color.startsWith('color(srgb') ? 255 : 1
    return [parts[0] * scale, parts[1] * scale, parts[2] * scale, parts[3] ?? 1]
  }
  const isCutOff = (element, [x, y, width, height]) => {
    for (let parent = element; parent && parent !== document.body; parent = parent.parentElement) {
      if (!/(hidden|clip|auto|scroll)/.test(getComputedStyle(parent).overflow)) continue
      const box = parent.getBoundingClientRect()
      if (
        x > box.right - 2 ||
        x + width < box.left + 2 ||
        y > box.bottom - 2 ||
        y + height < box.top + 2
      )
        return true
    }
    return false
  }

  const topBar = document.querySelector('.lf.is-scrolled .lf-top')
  const isUnderTopBar = (element, y) =>
    topBar && !topBar.contains(element) && element.closest('.lf-scroll') && y < topBar.clientHeight

  const found = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement
    const text = (node.textContent ?? '').trim().replace(/\s+/g, ' ')
    if (!text || !element || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEMPLATE)$/.test(element.tagName))
      continue
    if (!element.closest(within)) continue
    if (element.closest('[disabled], [aria-disabled="true"], [inert]')) continue
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue

    const style = getComputedStyle(element)
    const isSvg = element instanceof SVGElement
    if (isSvg && !/^(rgb|color)/.test(style.fill)) continue
    let colors = [channels(isSvg ? style.fill : style.webkitTextFillColor || style.color)]
    let opacity = 1
    let clip = null
    for (let parent = element; parent; parent = parent.parentElement) {
      const parentStyle = getComputedStyle(parent)
      opacity *= Number(parentStyle.opacity)
      if (!clip && parentStyle.webkitBackgroundClip.includes('text')) clip = parent
    }
    if (clip) {
      // Text filled with a gradient: every stop has to be readable.
      const stops = getComputedStyle(clip).backgroundImage.match(/rgba?\([^)]*\)/g)
      if (colors[0][3] < 0.1) {
        if (!stops) continue
        colors = stops.map(channels)
      }
      clip.setAttribute('data-contrast-clip', '')
    }

    const range = document.createRange()
    range.selectNodeContents(node)
    const boxes = [...range.getClientRects()]
      .filter((box) => box.width > 2 && box.height > 4)
      .map((box) => [box.x, box.y, box.width, box.height])
    if (!boxes.length || isCutOff(element, boxes[0]) || isUnderTopBar(element, boxes[0][1]))
      continue

    const size = parseFloat(style.fontSize)
    const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
    const name = (target) =>
      target ? [target.tagName.toLowerCase(), ...target.classList].join('.') : ''
    found.push({
      text: text.slice(0, 40),
      element: `${name(element.parentElement)} > ${name(element)}${element.closest('.arf-pg__node.is-locked') ? ' (locked)' : ''}`,
      colors,
      opacity,
      need: isLarge ? 3 : 4.5,
      rects: boxes.map(([x, y, width, height]) => [x + scrollX, y + scrollY, width, height])
    })
  }

  // What a field shows is no text node of the page.
  for (const field of document.querySelectorAll('input, textarea, select')) {
    if (!field.closest(within)) continue
    if (/^(checkbox|radio|file|hidden|range|color|image)$/.test(field.type) || field.disabled)
      continue
    const isSelect = field instanceof HTMLSelectElement
    const placeholder = field.value || isSelect ? '' : field.placeholder
    const text = placeholder || (isSelect ? field.selectedOptions[0]?.text : field.value)
    const box = field.getBoundingClientRect()
    if (!text || !field.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      continue
    if (box.width < 8 || box.height < 8 || field.closest('[inert]')) continue
    if (isCutOff(field, [box.x, box.y, box.width, box.height]) || isUnderTopBar(field, box.y))
      continue
    const style = getComputedStyle(field, placeholder ? '::placeholder' : null)
    let opacity = placeholder ? Number(style.opacity) : 1
    for (let parent = field; parent; parent = parent.parentElement)
      opacity *= Number(getComputedStyle(parent).opacity)
    found.push({
      text: text.slice(0, 40),
      element: `field ${field.name || field.className || field.tagName.toLowerCase()}`,
      colors: [channels(style.color)],
      opacity,
      need: 4.5,
      rects: [[box.x + 3, box.y + 3, box.width - 6, box.height - 6]]
    })
  }
  return found
}

const linear = (value) =>
  value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
const luminance = (color) =>
  0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2])
const hex = (color) =>
  `#${color
    .slice(0, 3)
    .map((value) => Math.round(value).toString(16).padStart(2, '0'))
    .join('')}`

/** The worst tenth, not the worst pixel: a rivet of the scene behind one letter does not hide a word. */
function worstSample(photo, [x, y, width, height], color, opacity) {
  const alpha = color[3] * opacity
  const samples = []
  const step = Math.max(1, Math.floor((width * height) / 1500))
  const [left, top, columns] = [Math.floor(x), Math.floor(y), Math.max(1, Math.floor(width))]
  for (let i = 0; i < columns * Math.max(1, Math.floor(height)); i += step) {
    const at = ((top + Math.floor(i / columns)) * photo.width + left + (i % columns)) * 4
    // nativeImage bitmaps are BGRA
    const paper = [photo.data[at + 2], photo.data[at + 1], photo.data[at]]
    const ink = paper.map((value, channel) => color[channel] * alpha + value * (1 - alpha))
    const [a, b] = [luminance(ink), luminance(paper)]
    samples.push({
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      ink: hex(ink),
      paper: hex(paper)
    })
  }
  samples.sort((a, b) => a.ratio - b.ratio)
  return samples[Math.floor(samples.length * 0.1)]
}

async function measureContrast(app, window, within = 'body') {
  const found = await window.evaluate(collectTexts, within)
  const pageWidth = await window.evaluate(() => innerWidth)
  const style = await window.addStyleTag({ content: HIDE_TEXT })
  const png = await window.screenshot({ animations: 'disabled' })
  await style.evaluate((element) => element.remove())
  const decoded = await app.evaluate(({ nativeImage }, base64) => {
    const image = nativeImage.createFromBuffer(Buffer.from(base64, 'base64'))
    return { ...image.getSize(), bitmap: image.toBitmap().toString('base64') }
  }, png.toString('base64'))
  const photo = { ...decoded, data: Buffer.from(decoded.bitmap, 'base64') }

  // The launcher zooms its page to fit the window: the photo is in screen pixels, the boxes are not.
  const zoom = photo.width / pageWidth

  return found.flatMap(({ text, element, colors, opacity, need, rects }) => {
    const samples = rects
      .map((rect) => rect.map((value) => value * zoom))
      .filter(
        ([x, y, width, height]) =>
          x >= 0 && y >= 0 && x + width <= photo.width && y + height <= photo.height
      )
      .flatMap((rect) => colors.map((color) => worstSample(photo, rect, color, opacity)))
      .sort((a, b) => a.ratio - b.ratio)
    return samples.length ? [{ text, element, need, ...samples[0] }] : []
  })
}

module.exports = { measureContrast }
