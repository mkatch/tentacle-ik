import './style.css'

const canvas = document.querySelector<HTMLCanvasElement>('#canvas')!
const ctx = canvas.getContext('2d')!

if (!ctx) {
  throw new Error('Canvas 2D context is not available')
}

type Vec2 = { x: number; y: number }

type View = {
  scale: number
  tx: number
  ty: number
  dpr: number
}

const LINE_START: Vec2 = { x: 0.5, y: 1 }
const mouse: Vec2 = { ...LINE_START }

let view: View = {
  scale: 1,
  tx: 0,
  ty: 0,
  dpr: 1,
}

function computeView(cssWidth: number, cssHeight: number, dpr: number): View {
  const scale = 0.8 * Math.min(cssWidth, cssHeight)
  return {
    scale,
    tx: cssWidth / 2 - 0.5 * scale,
    ty: cssHeight / 2 - 0.5 * scale,
    dpr,
  }
}

function canvasToScene(cssX: number, cssY: number, v: View): Vec2 {
  return {
    x: (cssX - v.tx) / v.scale,
    y: (cssY - v.ty) / v.scale,
  }
}

function resize() {
  const dpr = window.devicePixelRatio || 1
  const cssWidth = canvas.clientWidth
  const cssHeight = canvas.clientHeight
  canvas.width = Math.max(1, Math.round(cssWidth * dpr))
  canvas.height = Math.max(1, Math.round(cssHeight * dpr))
  view = computeView(cssWidth, cssHeight, dpr)
}

function onPointerMove(event: PointerEvent) {
  const rect = canvas.getBoundingClientRect()
  const scene = canvasToScene(event.clientX - rect.left, event.clientY - rect.top, view)
  mouse.x = scene.x
  mouse.y = scene.y
}

function applySceneTransform(v: View) {
  ctx.setTransform(v.scale * v.dpr, 0, 0, v.scale * v.dpr, v.tx * v.dpr, v.ty * v.dpr)
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  applySceneTransform(view)

  ctx.fillStyle = '#d3d3d3'
  ctx.fillRect(0, 0, 1, 1)

  const pixel = 1 / view.scale
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3 * pixel
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(LINE_START.x, LINE_START.y)
  ctx.lineTo(mouse.x, mouse.y)
  ctx.stroke()

  const radius = 4 * pixel
  ctx.fillStyle = '#ff0000'
  ctx.beginPath()
  ctx.arc(LINE_START.x, LINE_START.y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(mouse.x, mouse.y, radius, 0, Math.PI * 2)
  ctx.fill()

  requestAnimationFrame(draw)
}

window.addEventListener('pointermove', onPointerMove)
window.addEventListener('resize', resize)
new ResizeObserver(resize).observe(canvas)

resize()
requestAnimationFrame(draw)
