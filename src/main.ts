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

const LINE_START: Vec2 = { x: 0.5, y: 0 }
const PREFIX_START: Vec2 = { x: 0, y: -0.5 }
const mouse: Vec2 = { ...LINE_START }

const TOP_MARGIN = 0.5
const SCENE_LEFT = 0
const SCENE_TOP = -TOP_MARGIN
const SCENE_WIDTH = 1
const SCENE_HEIGHT = 1 + TOP_MARGIN

let view: View = {
  scale: 1,
  tx: 0,
  ty: 0,
  dpr: 1,
}

function computeView(cssWidth: number, cssHeight: number, dpr: number): View {
  const scale = 0.8 * Math.min(cssWidth / SCENE_WIDTH, cssHeight / SCENE_HEIGHT)
  const centerX = SCENE_LEFT + SCENE_WIDTH / 2
  const centerY = SCENE_TOP + SCENE_HEIGHT / 2
  return {
    scale,
    tx: cssWidth / 2 - centerX * scale,
    ty: cssHeight / 2 - centerY * scale,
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

function inSquare(p: Vec2): boolean {
  return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
}

function appendConnector(end: Vec2) {
  ctx.arc(0, 0, 0.5, -Math.PI / 2, 0)
  if (!inSquare(end)) {
    return
  }

  const denom = 0.5 - end.x
  if (denom === 0) {
    ctx.lineTo(end.x, end.y)
    return
  }

  const dx = end.x - LINE_START.x
  const dy = end.y - LINE_START.y
  const d2 = dx * dx + dy * dy
  const r = d2 / (2 * denom)
  const cx = 0.5 - r
  const startAngle = Math.atan2(0, r)
  const endAngle = Math.atan2(end.y, end.x - cx)
  const delta = Math.atan2(Math.sin(endAngle - startAngle), Math.cos(endAngle - startAngle))
  ctx.arc(cx, 0, Math.abs(r), startAngle, endAngle, delta < 0)
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  applySceneTransform(view)

  ctx.fillStyle = '#d3d3d3'
  ctx.fillRect(0, 0, 1, 1)

  const pixel = 1 / view.scale
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)'
  ctx.lineWidth = 1 * pixel
  ctx.beginPath()
  ctx.moveTo(0.5, 0)
  ctx.lineTo(0.5, 1)
  ctx.moveTo(0, 0.5)
  ctx.lineTo(1, 0.5)
  ctx.stroke()

  ctx.lineCap = 'round'

  ctx.strokeStyle = '#555555'
  ctx.lineWidth = 0.2
  ctx.beginPath()
  appendConnector(mouse)
  ctx.stroke()

  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3 * pixel
  ctx.beginPath()
  appendConnector(mouse)
  ctx.stroke()

  const radius = 4 * pixel
  ctx.fillStyle = '#ff0000'
  ctx.beginPath()
  ctx.arc(PREFIX_START.x, PREFIX_START.y, radius, 0, Math.PI * 2)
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
