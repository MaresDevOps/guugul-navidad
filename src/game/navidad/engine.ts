import {
  AIR_HAZARDS,
  CLEAR_TICKS,
  DINO_X,
  GROUND_Y,
  NavidadSim,
  ReplayRecorder,
  SIM_VERSION,
  TICK_DT,
  VIEW_H,
  VIEW_W,
  gamePressure,
  gameSpeed,
  layoutIssues,
  type ReplayPayload,
} from "../../../server/navidad-sim.ts"
import { DINO, HAZARD_FRAME, drawSprite, type Frame } from "./sprites.ts"

export { VIEW_W, VIEW_H, GROUND_Y, SIM_VERSION, gameSpeed, gamePressure, layoutIssues, type ReplayPayload }

const START_SPEED = 56
const DEAD_GRAVITY = 420
/**
 * Tope amplio por frame (0.25 s = 30 ticks) para que bajar FPS (<20 FPS)
 * nunca convierta el juego en cámara lenta.
 */
const MAX_FRAME_DT = 0.25
/** Desfase máximo permitido entre reloj real y tiempo simulado (contra debugger/throttling extremo). */
const MAX_WALL_DRIFT_SECONDS = 2.5

export type GameStatus = "ready" | "running" | "dead"
export type RunEndReason = "collision" | "hidden" | "drift"

export type RunResult = {
  score: number
  replay: ReplayPayload
  endedBy: RunEndReason
}

export type GameHooks = {
  onStart: (runSeq: number) => void
  onEnd: (result: RunResult) => void
  onScore: (score: number) => void
  onStatus: (status: GameStatus) => void
}

type Flake = { x: number; y: number; s: number; v: number; drift: number; front: boolean }

export class NavidadGame {
  private ctx: CanvasRenderingContext2D
  private sim = new NavidadSim()
  private recorder = new ReplayRecorder()
  private status: GameStatus = "ready"
  private locked = false
  private raf = 0
  private stopped = false
  private last = 0
  private accumulator = 0
  private runSeq = 0
  private wallStart = 0
  private deadFeet = GROUND_Y
  private deadVy = 0
  private jumpHeld = false
  private pendingJumpPress = false
  private blinkAt = 0
  private blinkClose = 0
  private duckKey = false
  private duckPointer = false
  private duckButton = false
  private lastScore = 0
  private step = 0
  private anim = 0
  private idle = 0
  private flash = 0
  private flakes: Flake[]

  private readonly onVisibility = () => {
    if (document.hidden && this.status === "running") {
      this.endRun("hidden")
      return
    }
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

  setSeed(runSeq: number, seed: number) {
    if (runSeq !== this.runSeq || this.status !== "running") return
    if (this.sim.hasSeed()) return
    this.sim.setSeed(seed)
  }

  failSeed(runSeq: number) {
    if (runSeq !== this.runSeq || this.status !== "running") return
    if (this.sim.hasSeed()) return
    // Semilla local de respaldo solo para dejar jugar offline; el envío al servidor requerirá sesión válida.
    const fallback = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0
    this.sim.setSeed(fallback || 1)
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
    this.pendingJumpPress = true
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
    this.runSeq += 1
    this.sim.reset(null)
    this.recorder.reset()
    this.accumulator = 0
    this.wallStart = performance.now()
    this.last = this.wallStart
    this.deadFeet = GROUND_Y
    this.deadVy = 0
    this.jumpHeld = false
    this.pendingJumpPress = false
    this.lastScore = 0
    this.step = 0
    this.anim = 0
    this.flash = 0
    this.status = "running"
    this.hooks.onStatus("running")
    this.hooks.onScore(0)
    this.hooks.onStart(this.runSeq)
  }

  private endRun(reason: RunEndReason) {
    if (this.status !== "running") return
    const replay = this.recorder.export(this.sim.tick)
    const finalScore = this.sim.score
    this.status = "dead"
    this.locked = true
    this.deadFeet = this.sim.feet
    this.deadVy = reason === "collision" ? -160 : 0
    this.flash = reason === "collision" ? 1 : 0.45
    this.jumpHeld = false
    this.pendingJumpPress = false
    this.releaseDuck()
    this.hooks.onStatus("dead")
    this.hooks.onEnd({ score: finalScore, replay, endedBy: reason })
  }

  private loop = (now: number) => {
    if (this.stopped) return
    const rawDt = Math.max(0, (now - this.last) / 1000)
    this.last = now
    this.update(Math.min(MAX_FRAME_DT, rawDt), now)
    this.draw()
    this.raf = requestAnimationFrame(this.loop)
  }

  private update(dt: number, now: number) {
    this.idle += dt
    if (this.status === "ready" && this.idle > this.blinkClose) this.armBlink(this.idle)
    this.updateSnow(dt)
    if (this.status === "dead") {
      this.deadVy = Math.min(720, this.deadVy + DEAD_GRAVITY * dt)
      this.deadFeet = Math.min(GROUND_Y, this.deadFeet + this.deadVy * dt)
      if (this.deadFeet >= GROUND_Y) this.deadVy = 0
      this.flash = Math.max(0, this.flash - dt * 2.4)
      return
    }
    if (this.status !== "running") return

    // Si la red tarda más de 1.5 s en entregar la semilla del servidor, esperamos justo
    // antes del primer obstáculo sin contar esa espera como desfase de reloj.
    if (this.sim.tick >= CLEAR_TICKS - 1 && !this.sim.hasSeed()) {
      this.wallStart += dt * 1000
      return
    }

    this.accumulator += dt
    let stepped = 0
    while (this.accumulator >= TICK_DT && this.status === "running") {
      if (this.sim.tick >= CLEAR_TICKS - 1 && !this.sim.hasSeed()) {
        this.accumulator = 0
        break
      }
      const jumpPress = this.pendingJumpPress
      this.pendingJumpPress = false
      const ducking = this.ducking
      const nextTick = this.sim.tick + 1
      this.recorder.record(nextTick, this.jumpHeld, ducking, jumpPress)
      const died = this.sim.stepTick(this.jumpHeld, ducking, jumpPress)
      this.accumulator -= TICK_DT
      stepped += 1

      if (this.sim.score !== this.lastScore) {
        this.lastScore = this.sim.score
        this.hooks.onScore(this.lastScore)
      }
      if (died) {
        this.endRun("collision")
        return
      }
    }

    if (this.status !== "running") return

    // Si el bucle se congeló (debugger, CPU throttling extremo < 4 FPS, suspensión),
    // detenemos la corrida en vez de permitir cámara lenta.
    const wallElapsed = (now - this.wallStart) / 1000
    if (wallElapsed - this.sim.runTime > MAX_WALL_DRIFT_SECONDS) {
      this.endRun("drift")
      return
    }

    if (stepped > 0) this.animate(stepped * TICK_DT)
  }

  private animate(dt: number) {
    if (this.sim.feet < GROUND_Y - 0.4) return
    this.anim += dt
    const interval = Math.max(0.08, 0.18 - (this.sim.speed - START_SPEED) / 900)
    if (this.anim >= interval) {
      this.anim = 0
      this.step ^= 1
    }
  }

  private armBlink(from: number) {
    this.blinkAt = from + 1 + Math.random() * 6
    this.blinkClose = this.blinkAt + 0.12
  }

  private currentFrame(): Frame {
    if (this.status === "dead") return DINO.dead
    if (this.sim.ducking || this.ducking) return DINO.duck[this.step]
    if (this.sim.feet < GROUND_Y - 0.8) return DINO.jump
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
    for (const obs of this.sim.obstacles) {
      const frame = HAZARD_FRAME[obs.kind]
      const bob = AIR_HAZARDS.has(obs.kind) ? Math.round(Math.sin(this.idle * 7 + obs.x * 0.2)) : 0
      drawSprite(ctx, frame.sprite, obs.x, obs.y + bob)
    }
    const frame = this.currentFrame()
    const feet = this.status === "dead" ? this.deadFeet : this.sim.feet
    const altitude = GROUND_Y - feet
    const shadowW = Math.max(4, 10 - altitude / 4)
    ctx.fillStyle = "#d5e2f2"
    ctx.fillRect(DINO_X + 3, GROUND_Y - 1, shadowW, 1)
    drawSprite(ctx, frame.sprite, DINO_X, feet - frame.sprite.h)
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
    const shift = this.sim.scroll * 0.3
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
    const offset = Math.floor(this.sim.scroll) % tile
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
