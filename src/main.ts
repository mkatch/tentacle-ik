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

type Mode = 'arc' | 'bezier'

const LINE_START: Vec2 = { x: 0.5, y: 0 }
const PREFIX_START: Vec2 = { x: 0, y: -0.5 }
const mouse: Vec2 = { ...LINE_START }
const modeLabel = document.querySelector<HTMLDivElement>('#mode-label')!

let mode: Mode = 'bezier'
const bezierControlPoints: Vec2[] = []
const BEZIER_SAMPLE_INTERVAL = 1 / 100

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

function clampToSquareAlongCenterRay(p: Vec2): Vec2 {
  const dx = p.x - 0.5
  const dy = p.y - 0.5
  const tx = dx === 0 ? Infinity : 0.5 / Math.abs(dx)
  const ty = dy === 0 ? Infinity : 0.5 / Math.abs(dy)
  const t = Math.min(1, tx, ty)
  return { x: 0.5 + t * dx, y: 0.5 + t * dy }
}

function cubicBezierPoint(points: Vec2[], t: number): Vec2 {
  const [p0, p1, p2, p3] = points
  const u = 1 - t
  const u2 = u * u
  const t2 = t * t
  return {
    x: u2 * u * p0.x + 3 * u2 * t * p1.x + 3 * u * t2 * p2.x + t2 * t * p3.x,
    y: u2 * u * p0.y + 3 * u2 * t * p1.y + 3 * u * t2 * p2.y + t2 * t * p3.y,
  }
}

function draw() {
  bezierControlPoints.length = 0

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
  ctx.beginPath()
  ctx.arc(0, 0, 0.5, -Math.PI / 2, 0)
  const end = clampToSquareAlongCenterRay(mouse)
  let connectorLength = 0
  const denom = 0.5 - end.x
  if (denom === 0) {
    ctx.lineTo(end.x, end.y)
    connectorLength += Math.hypot(end.x - LINE_START.x, end.y - LINE_START.y)
  } else {
    const dx = end.x - LINE_START.x
    const dy = end.y - LINE_START.y
    const d2 = dx * dx + dy * dy
    const r = d2 / (2 * denom)
    const cx = 0.5 - r
    const startAngle = Math.atan2(0, r)
    const endAngle = Math.atan2(end.y, end.x - cx)
    const delta = Math.atan2(Math.sin(endAngle - startAngle), Math.cos(endAngle - startAngle))
    connectorLength += Math.abs(r) * Math.abs(delta)
    if (mode === 'arc') {
      ctx.arc(cx, 0, Math.abs(r), startAngle, endAngle, delta < 0)
    } else {
      const rad = Math.abs(r)
      const k = (4 / 3) * Math.tan(delta / 4)
      const p1 = {
        x: cx + rad * (Math.cos(startAngle) - k * Math.sin(startAngle)),
        y: rad * (Math.sin(startAngle) + k * Math.cos(startAngle)),
      }
      const p2 = {
        x: cx + rad * (Math.cos(endAngle) + k * Math.sin(endAngle)),
        y: rad * (Math.sin(endAngle) - k * Math.cos(endAngle)),
      }
      bezierControlPoints.push({ ...LINE_START }, p1, p2, { ...end })
      ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, end.x, end.y)
    }
  }
  ctx.strokeStyle = '#555555'
  ctx.lineWidth = 0.2
  ctx.stroke()
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3 * pixel
  ctx.stroke()

  const radius = 4 * pixel
  ctx.fillStyle = '#ff0000'
  ctx.beginPath()
  ctx.arc(PREFIX_START.x, PREFIX_START.y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(end.x, end.y, radius, 0, Math.PI * 2)
  ctx.fill()

  if (bezierControlPoints.length > 0) {
    const sampleRadius = pixel
    const sampleSteps = Math.round(1 / BEZIER_SAMPLE_INTERVAL)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
    ctx.beginPath()
    for (let i = 0; i <= sampleSteps; i++) {
      const p = cubicBezierPoint(bezierControlPoints, i / sampleSteps)
      ctx.moveTo(p.x + sampleRadius, p.y)
      ctx.arc(p.x, p.y, sampleRadius, 0, Math.PI * 2)
    }
    ctx.fill()

    ctx.fillStyle = '#ff0000'
    for (let i = 0; i < bezierControlPoints.length - 1; i++) {
      const p = bezierControlPoints[i]
      ctx.beginPath()
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  modeLabel.textContent = `${mode}  ${connectorLength.toFixed(3)}`

  requestAnimationFrame(draw)
}

window.addEventListener('pointermove', onPointerMove)
window.addEventListener('keydown', (event) => {
  if (event.key !== 'F7') {
    return
  }
  event.preventDefault()
  mode = mode === 'arc' ? 'bezier' : 'arc'
})
window.addEventListener('resize', resize)
new ResizeObserver(resize).observe(canvas)

resize()
requestAnimationFrame(draw)
