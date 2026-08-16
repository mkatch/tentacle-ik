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
type SnapState = 'none' | 'snap' | 'retreat'
type ArcParams = { r: number; length: number }

const LINE_START: Vec2 = { x: 0.5, y: 0 }
const PREFIX_START: Vec2 = { x: 0, y: -0.5 }
const mouse: Vec2 = { ...LINE_START }
const modeLabel = document.querySelector<HTMLDivElement>('#mode-label')!

let mode: Mode = 'bezier'
const bezierControlPoints: Vec2[] = []
const BEZIER_SAMPLE_INTERVAL = 1 / 100
const SNAP_DURATION = 50
const REFERENCE_LARGE_RADIUS = 20
const SNAP_TARGETS: Record<string, ArcParams> = {
  KeyW: { r: Infinity, length: 0 },
  KeyS: { r: Infinity, length: 1 },
  KeyA: { r: 0.5, length: Math.PI / 4 },
  KeyD: { r: -0.5, length: Math.PI / 4 },
}

let currentArc: ArcParams = { r: Infinity, length: 0 }
let sourceArc: ArcParams = { r: Infinity, length: 0 }
let targetArc: ArcParams = { r: Infinity, length: 0 }
let snapState: SnapState = 'none'
let snapKey: string | null = null
let snapStartTime = 0
let snapEndTime = 0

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

function arcFromEndpoint(end: Vec2): ArcParams {
  const denom = 0.5 - end.x
  if (denom === 0) {
    return {
      r: Infinity,
      length: Math.hypot(end.x - LINE_START.x, end.y - LINE_START.y),
    }
  }
  const dx = end.x - LINE_START.x
  const dy = end.y - LINE_START.y
  const d2 = dx * dx + dy * dy
  const r = d2 / (2 * denom)
  const cx = 0.5 - r
  const startAngle = Math.atan2(0, r)
  const endAngle = Math.atan2(end.y, end.x - cx)
  const delta = endAngle - startAngle
  return { r, length: Math.abs(r) * Math.abs(delta) }
}

function mouseArc(): ArcParams {
  return arcFromEndpoint(clampToSquareAlongCenterRay(mouse))
}

function lerp(a: number, b: number, t: number): number {
  if (t <= 0) {
    return a
  }
  if (t >= 1) {
    return b
  }
  if (a === b) {
    return a
  }
  return (1 - t) * a + t * b
}

function lerpRadius(a: number, b: number, t: number): number {
  if (Math.sign(a) !== Math.sign(b) || !Number.isFinite(a) || !Number.isFinite(b)) {
    return 1 / lerp(1 / a, 1 / b, t)
  }
  return lerp(a, b, t)
}

function lerpArc(a: ArcParams, b: ArcParams, t: number): ArcParams {
  return { r: lerpRadius(a.r, b.r, t), length: lerp(a.length, b.length, t) }
}

function referenceLengthFromTip(tip: Vec2, arc: ArcParams): number {
  const dx = tip.x - 0.5
  const dy = tip.y - 0.5
  if (Math.abs(arc.r) >= REFERENCE_LARGE_RADIUS) {
    const projDy = Math.max(dy, 0.05)
    const dist = Math.hypot(dx, projDy)
    return arcFromEndpoint({
      x: 0.5 + (0.5 * dx) / dist,
      y: 0.5 + (0.5 * projDy) / dist,
    }).length
  }
  if (arc.r === 0) {
    return Math.PI / 4
  }
  const quarterLength = Math.abs(arc.r) * (Math.PI / 2)
  if (endpointFromArc({ r: arc.r, length: quarterLength }).y < 0.5) {
    return Math.PI / 4
  }
  const absDelta = Math.abs(arc.length / arc.r)
  const inside = dx * dx + dy * dy < 0.25
  let low = inside ? absDelta : 0
  let high = inside ? Math.PI / 2 : absDelta
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2
    const p = endpointFromArc({ r: arc.r, length: Math.abs(arc.r) * mid })
    const ex = p.x - 0.5
    const ey = p.y - 0.5
    if (ex * ex + ey * ey < 0.25) {
      low = mid
    } else {
      high = mid
    }
  }
  return Math.abs(arc.r) * high
}

function endpointFromArc(arc: ArcParams): Vec2 {
  if (!Number.isFinite(arc.r)) {
    return { x: LINE_START.x, y: LINE_START.y + arc.length }
  }
  const cx = 0.5 - arc.r
  const delta = arc.r === 0 ? 0 : arc.length / arc.r
  const endAngle = Math.atan2(0, arc.r) + delta
  const rad = Math.abs(arc.r)
  return {
    x: cx + rad * Math.cos(endAngle),
    y: rad * Math.sin(endAngle),
  }
}

function appendConnector(arc: ArcParams, recordBezier = true): Vec2 {
  const end = endpointFromArc(arc)
  if (!Number.isFinite(arc.r) || arc.r === 0) {
    ctx.lineTo(end.x, end.y)
    return end
  }
  const cx = 0.5 - arc.r
  const startAngle = Math.atan2(0, arc.r)
  const delta = arc.length / arc.r
  const endAngle = startAngle + delta
  const rad = Math.abs(arc.r)
  if (mode === 'arc') {
    ctx.arc(cx, 0, rad, startAngle, endAngle, delta < 0)
  } else {
    const k = (4 / 3) * Math.tan(delta / 4)
    const p1 = {
      x: cx + rad * (Math.cos(startAngle) - k * Math.sin(startAngle)),
      y: rad * (Math.sin(startAngle) + k * Math.cos(startAngle)),
    }
    const p2 = {
      x: cx + rad * (Math.cos(endAngle) + k * Math.sin(endAngle)),
      y: rad * (Math.sin(endAngle) - k * Math.cos(endAngle)),
    }
    if (recordBezier) {
      bezierControlPoints.push({ ...LINE_START }, p1, p2, { ...end })
    }
    ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, end.x, end.y)
  }
  return end
}

function resolveCurrentArc(): ArcParams {
  const time = performance.now()
  if (snapState === 'retreat' && time >= snapEndTime) {
    snapState = 'none'
    snapKey = null
  }
  if (snapState === 'none') {
    return mouseArc()
  }
  if (snapState === 'retreat') {
    targetArc = mouseArc()
  }
  const duration = snapEndTime - snapStartTime
  const t = duration <= 0 ? 1 : Math.min(1, Math.max(0, (time - snapStartTime) / duration))
  return lerpArc(sourceArc, targetArc, t)
}

function draw() {
  bezierControlPoints.length = 0
  currentArc = resolveCurrentArc()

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
  ctx.arc(0.5, 0.5, 0.5, 0, Math.PI)
  ctx.arc(0, 0, 0.5, Math.PI / 2, 0, true)
  ctx.arc(1, 0, 0.5, Math.PI, Math.PI / 2, true)
  ctx.stroke()

  ctx.lineCap = 'round'
  const connectorWidth = 0.2
  const tip = endpointFromArc(currentArc)
  const referenceLength = referenceLengthFromTip(tip, currentArc)

  ctx.beginPath()
  ctx.arc(0, 0, 0.5, -Math.PI / 2, 0)
  const end = appendConnector(currentArc)
  ctx.strokeStyle = '#555555'
  ctx.lineWidth = connectorWidth
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(LINE_START.x, LINE_START.y)
  appendConnector({ r: currentArc.r, length: referenceLength }, false)
  ctx.strokeStyle = '#bbbbbb'
  ctx.lineWidth = 0.05
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(0, 0, 0.5, -Math.PI / 2, 0)
  appendConnector(currentArc, false)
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

  const radiusLabel = Number.isFinite(currentArc.r) ? currentArc.r.toFixed(3) : '∞'
  modeLabel.textContent = `${mode}  ·  ${currentArc.length.toFixed(3)}  ·  ${referenceLength.toFixed(3)}  ·  ${radiusLabel}`

  requestAnimationFrame(draw)
}

window.addEventListener('pointermove', onPointerMove)
window.addEventListener('keydown', (event) => {
  if (event.key === 'F7') {
    event.preventDefault()
    mode = mode === 'arc' ? 'bezier' : 'arc'
    return
  }
  const snapTarget = SNAP_TARGETS[event.code]
  if (!snapTarget) {
    return
  }
  event.preventDefault()
  if (event.repeat) {
    return
  }
  sourceArc = { ...currentArc }
  targetArc = { ...snapTarget }
  snapState = 'snap'
  snapKey = event.code
  snapStartTime = performance.now()
  snapEndTime = snapStartTime + SNAP_DURATION
})
window.addEventListener('keyup', (event) => {
  if (snapState !== 'snap' || event.code !== snapKey) {
    return
  }
  const now = performance.now()
  const elapsed = Math.min(SNAP_DURATION, now - snapStartTime)
  sourceArc = { ...currentArc }
  snapState = 'retreat'
  snapKey = null
  snapStartTime = now
  snapEndTime = now + elapsed
})
window.addEventListener('resize', resize)
new ResizeObserver(resize).observe(canvas)

resize()
requestAnimationFrame(draw)
