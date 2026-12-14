import { DINO, HAZARDS, drawSprite, type Frame } from "./sprites.ts"

export const VIEW_W = 200
export const VIEW_H = 116
export const GROUND_Y = 98

const DINO_X = 10
const START_SPEED = 56
const MAX_SPEED = 118
const SPEED_RAMP = 0.85
/** Los primeros 700 segundos (7,000 puntos) se quedan como están. Después la velocidad sigue subiendo, despacio y para todos. */
const COMFORT_UNTIL = 700
const LATE_RAMP = 0.055
const LATE_CAP = 280
const PRESSURE_TAU = 12 * 60

/** Velocidad del suelo. Igual para cualquier partida: suave al inicio, más rápida cuanto más dura. */
export function gameSpeed(runTime: number) {
  const time = Math.max(0, runTime)
  if (time <= COMFORT_UNTIL) return Math.min(MAX_SPEED, START_SPEED + time * SPEED_RAMP)
  return Math.min(LATE_CAP, MAX_SPEED + (time - COMFORT_UNTIL) * LATE_RAMP)
}

/** 0 durante los primeros 700 segundos; se acerca a 1 en las partidas largas. */
export function gamePressure(runTime: number) {
  if (runTime <= COMFORT_UNTIL) return 0
  return 1 - Math.exp(-(runTime - COMFORT_UNTIL) / PRESSURE_TAU)
}

const GRAVITY = 420
const JUMP_H = 36
const JUMP_V = -Math.sqrt(2 * GRAVITY * JUMP_H)
/** A partir de esta altura, soltar el salto recorta el resto. Como el runner de Chrome. */
const MIN_JUMP = 16
const DROP_VY = 90
const CLEAR_TIME = 1.5
const WORLD_SCALE = VIEW_W / 600

export type GameStatus = "ready" | "running" | "dead"

export type GameHooks = {
  onStart: () => void
  onEnd: (score: number) => void
  onScore: (score: number) => void
  onStatus: (status: GameStatus) => void
}

type HazardId = "tree-s" | "tree-l" | "gift" | "chimney" | "deer" | "flake" | "star" | "angel" | "grinch"

const AIR: ReadonlySet<HazardId> = new Set(["flake", "star", "angel", "grinch"])

type Obstacle = {
  kind: HazardId
  frame: Frame
  x: number
  y: number
  /** Hueco libre detrás de este obstáculo antes de sacar el siguiente. */
  gap: number
}

type Flake = { x: number; y: number; s: number; v: number; drift: number; front: boolean }

type Rect = { x: number; y: number; w: number; h: number }

const HAZARD_FRAME: Record<HazardId, Frame> = {
  "tree-s": HAZARDS.treeS,
  "tree-l": HAZARDS.treeL,
  gift: HAZARDS.gift,
  chimney: HAZARDS.chimney,
  deer: HAZARDS.deer,
  flake: HAZARDS.flake,
  star: HAZARDS.star,
  angel: HAZARDS.angel,
  grinch: HAZARDS.grinch,
}

function flightLifts(flyer: Frame) {
  const run = DINO.run[0]
  const jump = DINO.jump
  const flyerInset = flyer.sprite.h - flyer.box.y - flyer.box.h
  const runTop = run.sprite.h - run.box.y
  const apexBottom = JUMP_H + (jump.sprite.h - jump.box.y - jump.box.h)
  // El obstáculo alto queda por encima de la cabeza y aun así lo roza el salto.
  const flyerTop = apexBottom + 8
  const highLift = flyerTop - flyer.box.h - flyerInset
  const minLift = runTop + 3 - flyerInset
  return {
    lowLift: DINO.duck[0].sprite.h + 2,
    highLift: Math.max(highLift, minLift),
  }
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function dinoRect(frame: Frame, altitude: number): Rect {
  const top = GROUND_Y - altitude - frame.sprite.h
  return {
    x: 0,
    y: top + frame.box.y,
    w: frame.box.w,
    h: frame.box.h,
  }
}

function hazardRect(frame: Frame, lift: number): Rect {
  const top = GROUND_Y - lift - frame.sprite.h
  return { x: 0, y: top + frame.box.y, w: frame.box.w, h: frame.box.h }
}

/** Comprueba que agacharse, correr y saltar queden en bandas distintas. */
export function layoutIssues() {
  const issues: string[] = []
  const run = dinoRect(DINO.run[0], 0)
  const duck = dinoRect(DINO.duck[0], 0)
  const apex = dinoRect(DINO.jump, JUMP_H)
  const flying: [Frame, string][] = [
    [HAZARDS.flake, "copo"],
    [HAZARDS.star, "estrella"],
    [HAZARDS.angel, "ángel"],
    [HAZARDS.grinch, "Grinch"],
  ]
  for (const [frame, name] of flying) {
    const { lowLift, highLift } = flightLifts(frame)
    const low = hazardRect(frame, lowLift)
    const high = hazardRect(frame, highLift)
    if (!overlaps(run, low)) issues.push(`correr no alcanza al ${name} bajo`)
    if (overlaps(duck, low)) issues.push(`agacharse choca con el ${name} bajo`)
    if (overlaps(run, high)) issues.push(`correr choca con el ${name} alto`)
    if (overlaps(duck, high)) issues.push(`agacharse choca con el ${name} alto`)
    if (overlaps(apex, low)) issues.push(`el salto no supera al ${name} bajo`)
    if (!overlaps(apex, high)) issues.push(`el salto supera al ${name} alto`)
    if (high.y < 1) issues.push(`el ${name} alto se sale del cielo`)
  }
  const grounded: [Frame, string][] = [
    [HAZARDS.treeS, "árbol chico"],
    [HAZARDS.treeL, "árbol alto"],
    [HAZARDS.gift, "regalo"],
    [HAZARDS.chimney, "chimenea"],
    [HAZARDS.deer, "reno"],
  ]
  for (const [frame, name] of grounded) {
    const rect = hazardRect(frame, 0)
    if (!overlaps(run, rect)) issues.push(`correr no choca con el ${name}`)
    if (overlaps(apex, rect)) issues.push(`el salto no supera al ${name}`)
  }
  if (apex.y < 1) issues.push("el salto se sale del cielo")
  return issues
}

export class NavidadGame {
  private ctx: CanvasRenderingContext2D
  private status: GameStatus = "ready"
  private locked = false
  private raf = 0
  private stopped = false
  private last = 0
  private feet = GROUND_Y
  private vy = 0
  private jumpBuffer = 0
  private jumpHeld = false
  private dropArmed = false
  private blinkAt = 0
  private blinkClose = 0
  private duckKey = false
  private duckPointer = false
  private duckButton = false
  private speed = START_SPEED
  private runTime = 0
  private score = 0
  private travel = 0
  private scroll = 0
  private step = 0
  private anim = 0
  private idle = 0
  private flash = 0
  private lastKind: HazardId | "" = ""
  private obstacles: Obstacle[] = []
  private flakes: Flake[]
  private readonly onVisibility = () => {
    this.last = performance.now()
  }

  private hooks: GameHooks

  constructor(canvas: HTMLCanvasElement, hooks: GameHooks) {
    this.hooks = hooks
    const ctx = canvas.getContext("2d", { alpha: false })
    if (!ctx) throw new Error("No hay contexto de canvas")
    this.ctx = ctx
    this.ctx.imageSmoothingEnabled = false
    this.flakes = Array.from({ length: 32 }, () => this.makeFlake(true))
    this.armBlink(0)
    document.addEventListener("visibilitychange", this.onVisibility)
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  destroy() {
    this.stopped = true
    cancelAnimationFrame(this.raf)
    document.removeEventListener("visibilitychange", this.onVisibility)
  }

  acceptsInput() {
    return !this.locked && this.status !== "dead"
  }

  setLocked(locked: boolean) {
    this.locked = locked
    if (locked) this.releaseDuck()
  }

  setDuckKey(on: boolean) {
    this.duckKey = on
  }

  setDuckPointer(on: boolean) {
    this.duckPointer = on
  }

  setDuckButton(on: boolean) {
    this.duckButton = on
  }

  jump() {
    if (!this.acceptsInput()) return
    if (this.status === "ready") this.begin()
    this.jumpHeld = true
    if (this.status !== "running") return
    this.jumpBuffer = 0.16
  }

  /** Soltar espacio, la flecha o el botón recorta el salto si ya pasó la altura mínima. */
  releaseJump() {
    this.jumpHeld = false
  }

  restart() {
    this.locked = false
    this.releaseDuck()
    this.begin()
  }

  private get ducking() {
    return this.duckKey || this.duckPointer || this.duckButton
  }

  private releaseDuck() {
    this.duckKey = false
    this.duckPointer = false
    this.duckButton = false
  }

  private begin() {
    this.obstacles = []
    this.travel = 0
    this.runTime = 0
    this.score = 0
    this.speed = START_SPEED
    this.feet = GROUND_Y
    this.vy = 0
    this.jumpBuffer = 0
    this.jumpHeld = false
    this.dropArmed = false
    this.step = 0
    this.anim = 0
    this.flash = 0
    this.lastKind = ""
    this.status = "running"
    this.hooks.onStatus("running")
    this.hooks.onScore(0)
    this.hooks.onStart()
  }

  private die() {
    if (this.status !== "running") return
    this.status = "dead"
    this.locked = true
    this.vy = -160
    this.flash = 1
    this.releaseDuck()
    this.hooks.onStatus("dead")
    this.hooks.onEnd(this.score)
  }

  private loop = (now: number) => {
    if (this.stopped) return
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.update(dt)
    this.draw()
    this.raf = requestAnimationFrame(this.loop)
  }

  private update(dt: number) {
    this.idle += dt
    if (this.status === "ready" && this.idle > this.blinkClose) this.armBlink(this.idle)
    this.updateSnow(dt)
    if (this.status === "dead") {
      this.integrate(dt, GRAVITY)
      this.settle()
      this.flash = Math.max(0, this.flash - dt * 2.4)
      return
    }
    if (this.status !== "running") return

    this.runTime += dt
    const score = Math.floor(this.runTime * 10)
    if (score !== this.score) {
      this.score = score
      this.hooks.onScore(score)
    }
    this.speed = gameSpeed(this.runTime)
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)

    let left = dt
    while (left > 0 && this.status === "running") {
      const step = Math.min(1 / 120, left)
      const gravity = this.ducking && this.feet < GROUND_Y - 0.4 ? GRAVITY * 3 : GRAVITY
      this.integrate(step, gravity)
      this.shortenJump()
      this.dropJump()
      this.settle()
      this.consumeJump()
      this.shift(step)
      if (this.collides()) this.die()
      left -= step
    }
    if (this.status !== "running") return
    this.obstacles = this.obstacles.filter((obs) => obs.x + obs.frame.sprite.w > -12)
    if (this.shouldSpawn()) this.spawn()
    this.animate(dt)
  }

  private integrate(dt: number, gravity: number) {
    this.vy = Math.min(720, this.vy + gravity * dt)
    this.feet += this.vy * dt
  }

  private settle() {
    if (this.feet >= GROUND_Y) {
      this.feet = GROUND_Y
      this.vy = 0
      this.dropArmed = false
    }
  }

  /** Si sueltas antes de tiempo, el salto sigue subiendo pero a la mitad de velocidad. */
  private shortenJump() {
    if (this.jumpHeld || this.feet >= GROUND_Y - 0.4) return
    const altitude = GROUND_Y - this.feet
    if (altitude >= MIN_JUMP && this.vy < JUMP_V / 2) this.vy = JUMP_V / 2
  }

  /** Abajo en el aire cancela la subida y deja caer, como al agacharse en pleno salto. */
  private dropJump() {
    if (!this.ducking || this.dropArmed || this.feet >= GROUND_Y - 0.4) return
    this.dropArmed = true
    if (this.vy < DROP_VY) this.vy = DROP_VY
  }

  private consumeJump() {
    const wantsJump = this.jumpHeld || this.jumpBuffer > 0
    if (!wantsJump || this.ducking) return
    if (this.feet < GROUND_Y - 0.4) return
    this.vy = JUMP_V
    this.feet = GROUND_Y - 0.2
    this.jumpBuffer = 0
    this.dropArmed = false
  }

  private shift(dt: number) {
    const dx = this.speed * dt
    this.travel += dx
    this.scroll += dx
    for (const obs of this.obstacles) obs.x -= dx
  }

  private animate(dt: number) {
    if (this.feet < GROUND_Y - 0.4) return
    this.anim += dt
    const interval = Math.max(0.08, 0.18 - (this.speed - START_SPEED) / 900)
    if (this.anim >= interval) {
      this.anim = 0
      this.step ^= 1
    }
  }

  private shouldSpawn() {
    if (this.runTime < CLEAR_TIME) return false
    const first = this.obstacles[0]
    if (this.obstacles.length > 1 && first && first.x + first.frame.sprite.w > -8) return false
    const last = this.obstacles[this.obstacles.length - 1]
    if (!last) return true
    return last.x + last.frame.sprite.w + last.gap < VIEW_W
  }

  /**
   * Hueco entre obstáculos. Los primeros 700 segundos conservan el hueco de siempre.
   * Después el margen se acorta poco a poco, el mismo recorte en cada partida.
   */
  private rollGap(width: number) {
    const pressure = gamePressure(this.runTime)
    const speedUnit = (this.speed / START_SPEED) * 6 * (1 - 0.38 * pressure)
    const margin = 120 * 0.6 * (1 - 0.5 * pressure)
    const min = (width * speedUnit + margin) * WORLD_SCALE
    const max = min * (1.5 - 0.25 * pressure)
    return min + Math.random() * (max - min)
  }

  private spawn() {
    const kind = this.pickKind()
    const frame = HAZARD_FRAME[kind]
    const lifts = flightLifts(frame)
    const lift = !AIR.has(kind) ? 0 : Math.random() < 0.62 ? lifts.lowLift : lifts.highLift
    this.obstacles.push({
      kind,
      frame,
      x: VIEW_W + 6,
      y: GROUND_Y - lift - frame.sprite.h,
      gap: this.rollGap(frame.sprite.w),
    })
    this.lastKind = kind
  }

  private pickKind(): HazardId {
    if (this.travel < 280) return "tree-s"
    const canFly = this.speed > 64 && (this.lastKind === "" || !AIR.has(this.lastKind))
    if (canFly && Math.random() < 0.3 + 0.08 * gamePressure(this.runTime)) {
      const flyers: HazardId[] = ["flake", "star", "angel", "grinch"]
      return flyers[Math.floor(Math.random() * flyers.length)] ?? "flake"
    }
    const roll = Math.random()
    if (roll < 0.22) return "tree-s"
    if (roll < 0.44) return "tree-l"
    if (roll < 0.64) return "gift"
    if (roll < 0.82) return "chimney"
    return "deer"
  }

  private collides() {
    const frame = this.currentFrame()
    const dino = this.placed(frame, this.feet, DINO_X)
    for (const obs of this.obstacles) {
      const hazard = {
        x: obs.x + obs.frame.box.x,
        y: obs.y + obs.frame.box.y,
        w: obs.frame.box.w,
        h: obs.frame.box.h,
      }
      if (overlaps(dino, hazard)) return true
    }
    return false
  }

  private placed(frame: Frame, feet: number, x: number): Rect {
    const top = feet - frame.sprite.h
    return { x: x + frame.box.x, y: top + frame.box.y, w: frame.box.w, h: frame.box.h }
  }

  private armBlink(from: number) {
    this.blinkAt = from + 1 + Math.random() * 6
    this.blinkClose = this.blinkAt + 0.12
  }

  private currentFrame(): Frame {
    if (this.status === "dead") return DINO.dead
    if (this.ducking) return DINO.duck[this.step]
    if (this.feet < GROUND_Y - 0.8) return DINO.jump
    if (this.status === "ready" && this.idle >= this.blinkAt && this.idle < this.blinkClose) return DINO.blink
    return DINO.run[this.step]
  }

  private updateSnow(dt: number) {
    for (const flake of this.flakes) {
      flake.y += flake.v * dt
      flake.x += flake.drift * dt
      if (flake.y > VIEW_H) {
        flake.y = -2
        flake.x = Math.random() * VIEW_W
      }
      if (flake.x < -2) flake.x = VIEW_W
      if (flake.x > VIEW_W + 2) flake.x = 0
    }
  }

  private makeFlake(anywhere: boolean): Flake {
    return {
      x: Math.random() * VIEW_W,
      y: anywhere ? Math.random() * VIEW_H : -2,
      s: Math.random() < 0.75 ? 1 : 2,
      v: 14 + Math.random() * 28,
      drift: -6 + Math.random() * 12,
      front: Math.random() < 0.35,
    }
  }

  private draw() {
    const ctx = this.ctx
    ctx.fillStyle = "#d7e7ff"
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    this.drawHills()
    this.drawLights()
    this.drawFlakes(false)
    this.drawGround()
    for (const obs of this.obstacles) {
      const bob = AIR.has(obs.kind) ? Math.round(Math.sin(this.idle * 7 + obs.x * 0.2)) : 0
      drawSprite(ctx, obs.frame.sprite, obs.x, obs.y + bob)
    }
    const frame = this.currentFrame()
    const altitude = GROUND_Y - this.feet
    const shadowW = Math.max(4, 10 - altitude / 4)
    ctx.fillStyle = "#d5e2f2"
    ctx.fillRect(DINO_X + 3, GROUND_Y - 1, shadowW, 1)
    drawSprite(ctx, frame.sprite, DINO_X, this.feet - frame.sprite.h)
    this.drawFlakes(true)
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.45
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)
      ctx.globalAlpha = 1
    }
  }

  private drawHills() {
    const ctx = this.ctx
    ctx.fillStyle = "#c5daf6"
    const shift = this.scroll * 0.3
    for (let x = 0; x < VIEW_W; x++) {
      const h = 5 + Math.round(Math.sin((x + shift) / 18) * 3 + Math.sin((x + shift) / 7) * 1.4)
      ctx.fillRect(x, GROUND_Y - h, 1, h)
    }
  }

  private drawLights() {
    const ctx = this.ctx
    ctx.fillStyle = "#06703a"
    for (let x = 0; x < VIEW_W; x++) {
      ctx.fillRect(x, 3 + (Math.floor(x / 8) % 2), 1, 1)
    }
    const bulbs = ["#ff3131", "#fabd09", "#00ab4b", "#2563eb"]
    for (let i = 0; i < VIEW_W; i += 10) {
      ctx.fillStyle = bulbs[(i / 10) % bulbs.length] ?? "#ffffff"
      ctx.fillRect(i, 4 + (Math.floor(i / 10) % 2), 2, 2)
    }
  }

  private drawGround() {
    const ctx = this.ctx
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y)
    ctx.fillStyle = "#94a3b8"
    ctx.fillRect(0, GROUND_Y, VIEW_W, 1)
    ctx.fillStyle = "#e2e8f0"
    const tile = 10
    const offset = Math.floor(this.scroll) % tile
    for (let x = -tile; x < VIEW_W + tile; x += tile) {
      const px = x - offset
      ctx.fillRect(px + 1, GROUND_Y + 4, 2, 1)
      ctx.fillRect(px + 6, GROUND_Y + 7, 2, 1)
    }
  }

  private drawFlakes(front: boolean) {
    const ctx = this.ctx
    for (const flake of this.flakes) {
      if (flake.front !== front) continue
      ctx.fillStyle = flake.front ? "#ffffff" : "#eff6ff"
      ctx.fillRect(Math.round(flake.x), Math.round(flake.y), flake.s, flake.s)
    }
  }
}
