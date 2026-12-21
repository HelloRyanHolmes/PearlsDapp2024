'use strict'
const byId = id => document.getElementById(id)
const statusLine = document.querySelector('[role=status]')
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const initial = {
  Background:'Land', Body:'Black', Emotion:'Arrogant', Clothes:'Bell',
  Ears:'Groovy', Eyewear:'Beat Up', Hair:'Crazy', Hand:'Sup'
}
const selected = {...initial}
const fields = {}
let layers, revision = 0, png
const cache = new Map()

function variants(key) {
  if (key === 'Hand') return layers['Hand ' + selected.Body]
  if (key === 'Emotion' && selected.Body === 'Black') return layers['Emotion Dark Skin']
  return layers[key === 'Ears' ? 'Ear Assets' : key]
}
function choices(key) {
  const items = Object.keys(variants(key))
  return ['Body','Emotion'].includes(key) ? items : ['None',...items]
}
function sync() {
  for (const key of Object.keys(initial)) {
    const values = choices(key)
    if (!values.includes(selected[key])) selected[key] = values[0]
    fields[key].replaceChildren(...values.map(name => new Option(name,name)))
    fields[key].value = selected[key]
  }
  render()
}
function createRow(key) {
  const row = document.createElement('div')
  row.className = 'row'
  const label = document.createElement('label')
  label.htmlFor = key
  label.textContent = key
  const select = fields[key] = document.createElement('select')
  select.id = key
  select.onchange = () => { selected[key] = select.value; sync() }
  function step(direction) {
    const button = document.createElement('button')
    button.textContent = direction === 1 ? '›' : '‹'
    button.setAttribute('aria-label', (direction === 1 ? 'Next ' : 'Previous ') + key)
    button.onclick = () => {
      const values = choices(key)
      selected[key] = values[(select.selectedIndex + direction + values.length) % values.length]
      sync()
    }
    return button
  }
  row.append(label,step(-1),select,step(1))
  byId('controls').append(row)
}
function image(file) {
  if (!cache.has(file)) {
    const img = new Image()
    img.src = '/pearl-studio/' + file
    cache.set(file,img.decode().then(() => img).catch(error => {
      cache.delete(file)
      throw error
    }))
  }
  return cache.get(file)
}
function retry(message,action) {
  statusLine.textContent = message
  const button = document.createElement('button')
  button.textContent = 'Retry'
  button.onclick = action
  statusLine.append(button)
}
async function render() {
  const current = ++revision
  byId('save').disabled = true
  statusLine.textContent = 'Loading artwork…'
  const files = Object.keys(initial).map(key => variants(key)[selected[key]]).filter(Boolean)
  // Keep only this composition decoded. Each full layer uses about 16 MB.
  for (const file of cache.keys()) if (!files.includes(file)) cache.delete(file)
  try {
    const images = await Promise.all(files.map(image))
    if (revision !== current) return
    ctx.clearRect(0,0,canvas.width,canvas.height)
    for (const img of images) ctx.drawImage(img,0,0)
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'))
    if (revision !== current) return
    if (!blob) throw Error('PNG unavailable')
    if (png) URL.revokeObjectURL(png)
    png = URL.createObjectURL(blob)
    byId('save').disabled = false
    statusLine.textContent = '2008 × 2008 PNG'
  } catch {
    if (revision === current) retry('Could not load the artwork.',render)
  }
}
byId('mode').onclick = () => {
  byId('mode').textContent = document.body.classList.toggle('dark') ? 'Light mode' : 'Dark mode'
}
byId('save').onclick = () => {
  const link = document.createElement('a')
  link.download = 'my-pearl.png'
  link.href = png
  document.body.append(link)
  link.click()
  link.remove()
}
byId('random').onclick = () => {
  for (const key of Object.keys(initial)) {
    const options = choices(key)
    selected[key] = options[Math.floor(Math.random()*options.length)]
  }
  sync()
}
byId('reset').onclick = () => { Object.assign(selected,initial); sync() }
async function start() {
  try {
    const response = await fetch('/pearl-studio/layers.json')
    if (!response.ok) throw Error('Missing collection')
    layers = await response.json()
    byId('controls').replaceChildren()
    Object.keys(initial).forEach(createRow)
    sync()
    byId('random').disabled = byId('reset').disabled = false
  } catch {
    retry('Could not load the collection.',start)
  }
}
start()

const menu = byId('menu')
function toggleMenu(open) {
  menu.setAttribute('aria-expanded',String(open))
  menu.textContent = open ? 'Close' : 'Menu'
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true')
byId('nav').onclick = () => toggleMenu(false)
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false)
    menu.focus()
  }
})
