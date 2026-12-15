export const SIM_VERSION = 2

export const VIEW_W = 200
export const VIEW_H = 116
export const GROUND_Y = 98
export const DINO_X = 10

export const TICK_HZ = 120
export const TICK_DT = 1 / TICK_HZ
export const TICKS_PER_POINT = 12
export const CLEAR_TICKS = Math.round(1.5 * TICK_HZ)
export const JUMP_BUFFER_TICKS = 19

const START_SPEED = 56
const MAX_SPEED = 118
const SPEED_RAMP = 0.85
/** Los primeros 700 segundos (7,000 puntos) se quedan como están. Después la velocidad sigue subiendo, despacio y para todos. */
const COMFORT_UNTIL = 700
const LATE_RAMP = 0.055
const LATE_CAP = 280
const PRESSURE_TAU = 12 * 60

const GRAVITY = 420
const JUMP_H = 36
const JUMP_V = -Math.sqrt(2 * GRAVITY * JUMP_H)
/** A partir de esta altura, soltar el salto recorta el resto. Como el runner de Chrome. */
const MIN_JUMP = 16
const DROP_VY = 90
const WORLD_SCALE = VIEW_W / 600

/** Tope de ticks aceptados en un replay (2.5 horas = 90,000 pts) para evitar DoS de CPU en el servidor. */
export const MAX_REPLAY_TICKS = 1_080_000
/** Tope de cambios de entrada en un replay (~50,000 transiciones). */
export const MAX_REPLAY_EVENTS = 50_000
/** Tope de longitud de la cadena de eventos (~320 KB). */
export const MAX_REPLAY_STRING_LEN = 320_000

export type Rect = { x: number; y: number; w: number; h: number }

export type Geometry = {
  w: number
  h: number
  box: Rect
}

export type HazardId =
  | "tree-s"
  | "tree-l"
  | "gift"
  | "chimney"
  | "deer"
  | "flake"
  | "star"
  | "angel"
  | "grinch"

export const AIR_HAZARDS: ReadonlySet<HazardId> = new Set([
  "flake",
  "star",
  "angel",
  "grinch",
])

const RUN_W = 16
const RUN_H = 20
const DUCK_W = 22
const DUCK_H = 11

function actorGeometry(w: number, h: number, legs: number): Geometry {
  const shrink = Math.max(2, Math.floor(w * 0.18))
  return {
    w,
    h,
    box: {
      x: shrink,
      y: 1,
      w: Math.max(8, w - shrink * 2),
      h: Math.max(6, h - 1 - legs),
    },
  }
}

export const DINO_GEOM = {
  run: actorGeometry(RUN_W, RUN_H, 4),
  jump: actorGeometry(RUN_W, RUN_H, 4),
  duck: actorGeometry(DUCK_W, DUCK_H, 2),
} as const

function hazardGeometry(w: number, h: number): Geometry {
  return {
    w,
    h,
    box: { x: 1, y: 1, w: Math.max(4, w - 2), h: Math.max(4, h - 2) },
  }
}

/**
 * Dimensiones y hitboxes fijos y deterministas para todos los obstáculos.
 * Coinciden con los iconos rasterizados de Icons8 y garantizan que navegador
 * y servidor ejecuten exactamente la misma física sin depender del canvas.
 */
export const HAZARD_GEOM: Record<HazardId, Geometry> = {
  "tree-s": hazardGeometry(14, 18),
  "tree-l": hazardGeometry(20, 26),
  gift: hazardGeometry(16, 16),
  chimney: hazardGeometry(22, 19),
  deer: hazardGeometry(18, 18),
  flake: hazardGeometry(15, 16),
  star: hazardGeometry(16, 15),
  angel: hazardGeometry(16, 20),
  grinch: hazardGeometry(18, 18),
}

export type SimObstacle = {
  kind: HazardId
  geom: Geometry
  x: number
  y: number
  gap: number
}

export type ReplayEvent = {
  tick: number
  mask: number
}

export type ReplayPayload = {
  ticks: number
  events: string
}

export const INPUT_JUMP_HELD = 1
export const INPUT_DUCK = 2
export const INPUT_JUMP_PRESS = 4

/** PRNG determinista Mulberry32: idéntico en todos los motores JS (navegador y Node). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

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

export function flightLifts(flyer: Geometry) {
  const run = DINO_GEOM.run
  const jump = DINO_GEOM.jump
  const flyerInset = flyer.h - flyer.box.y - flyer.box.h
  const runTop = run.h - run.box.y
  const apexBottom = JUMP_H + (jump.h - jump.box.y - jump.box.h)
  // El obstáculo alto queda por encima de la cabeza y aun así lo roza el salto.
  const flyerTop = apexBottom + 8
  const highLift = flyerTop - flyer.box.h - flyerInset
  const minLift = runTop + 3 - flyerInset
  return {
    lowLift: DINO_GEOM.duck.h + 2,
    highLift: Math.max(highLift, minLift),
  }
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function dinoRectAt(geom: Geometry, altitude: number): Rect {
  const top = GROUND_Y - altitude - geom.h
  return {
    x: 0,
    y: top + geom.box.y,
    w: geom.box.w,
    h: geom.box.h,
  }
}

function hazardRectAt(geom: Geometry, lift: number): Rect {
  const top = GROUND_Y - lift - geom.h
  return { x: 0, y: top + geom.box.y, w: geom.box.w, h: geom.box.h }
}

/** Comprueba que agacharse, correr y saltar queden en bandas distintas. */
export function layoutIssues() {
  const issues: string[] = []
  const run = dinoRectAt(DINO_GEOM.run, 0)
  const duck = dinoRectAt(DINO_GEOM.duck, 0)
  const apex = dinoRectAt(DINO_GEOM.jump, JUMP_H)
  const flying: [HazardId, string][] = [
    ["flake", "copo"],
    ["star", "estrella"],
    ["angel", "ángel"],
    ["grinch", "Grinch"],
  ]
  for (const [id, name] of flying) {
    const geom = HAZARD_GEOM[id]
    const { lowLift, highLift } = flightLifts(geom)
    const low = hazardRectAt(geom, lowLift)
    const high = hazardRectAt(geom, highLift)
    if (!overlaps(run, low)) issues.push(`correr no alcanza al ${name} bajo`)
    if (overlaps(duck, low)) issues.push(`agacharse choca con el ${name} bajo`)
    if (overlaps(run, high)) issues.push(`correr choca con el ${name} alto`)
    if (overlaps(duck, high)) issues.push(`agacharse choca con el ${name} alto`)
    if (overlaps(apex, low)) issues.push(`el salto no supera al ${name} bajo`)
    if (!overlaps(apex, high)) issues.push(`el salto supera al ${name} alto`)
    if (high.y < 1) issues.push(`el ${name} alto se sale del cielo`)
  }
  const grounded: [HazardId, string][] = [
    ["tree-s", "árbol chico"],
    ["tree-l", "árbol alto"],
    ["gift", "regalo"],
    ["chimney", "chimenea"],
    ["deer", "reno"],
  ]
  for (const [id, name] of grounded) {
    const rect = hazardRectAt(HAZARD_GEOM[id], 0)
    if (!overlaps(run, rect)) issues.push(`correr no choca con el ${name}`)
    if (overlaps(apex, rect)) issues.push(`el salto no supera al ${name}`)
  }
  if (apex.y < 1) issues.push("el salto se sale del cielo")
  return issues
}

/**
 * Simulación determinista pura del dinosaurio de Navidad.
 * El navegador la ejecuta en vivo a 120 Hz y el servidor la vuelve a ejecutar
 * con la semilla de la sesión y los eventos grabados para verificar el puntaje.
 */
export class NavidadSim {
  tick = 0
  runTime = 0
  score = 0
  speed = START_SPEED
  feet = GROUND_Y
  vy = 0
  travel = 0
  scroll = 0
  dead = false
  ducking = false
  jumpHeld = false
  obstacles: SimObstacle[] = []

  private rng: (() => number) | null = null
  private jumpBufferTicks = 0
  private dropArmed = false
  private lastKind: HazardId | "" = ""

  constructor(seed: number | null = null) {
    if (seed !== null) this.setSeed(seed)
  }

  setSeed(seed: number) {
    this.rng = createRng(seed >>> 0)
  }

  hasSeed() {
    return this.rng !== null
  }

  reset(seed: number | null = null) {
    this.tick = 0
    this.runTime = 0
    this.score = 0
    this.speed = START_SPEED
    this.feet = GROUND_Y
    this.vy = 0
    this.travel = 0
    this.scroll = 0
    this.dead = false
    this.ducking = false
    this.jumpHeld = false
    this.obstacles = []
    this.jumpBufferTicks = 0
    this.dropArmed = false
    this.lastKind = ""
    this.rng = seed !== null ? createRng(seed >>> 0) : null
  }

  /** Avanza exactamente 1 tick (1/120 s). Devuelve true si chocó en este tick. */
  stepTick(jumpHeld: boolean, ducking: boolean, jumpPress: boolean): boolean {
    if (this.dead) return true

    this.tick += 1
    this.runTime = this.tick * TICK_DT
    this.score = Math.floor(this.tick / TICKS_PER_POINT)
    this.speed = gameSpeed(this.runTime)

    this.jumpHeld = jumpHeld
    this.ducking = ducking
    if (jumpPress) this.jumpBufferTicks = JUMP_BUFFER_TICKS
    else if (this.jumpBufferTicks > 0) this.jumpBufferTicks -= 1

    const gravity = this.ducking && this.feet < GROUND_Y - 0.4 ? GRAVITY * 3 : GRAVITY
    this.vy = Math.min(720, this.vy + gravity * TICK_DT)
    this.feet += this.vy * TICK_DT
    this.shortenJump()
    this.dropJump()
    this.settle()
    this.consumeJump()
    this.shift(TICK_DT)

    if (this.collides()) {
      this.dead = true
      return true
    }

    this.obstacles = this.obstacles.filter((obs) => obs.x + obs.geom.w > -12)
    if (this.shouldSpawn()) this.spawn()
    return false
  }

  private settle() {
    if (this.feet >= GROUND_Y) {
      this.feet = GROUND_Y
      this.vy = 0
      this.dropArmed = false
    }
  }

  private shortenJump() {
    if (this.jumpHeld || this.feet >= GROUND_Y - 0.4) return
    const altitude = GROUND_Y - this.feet
    if (altitude >= MIN_JUMP && this.vy < JUMP_V / 2) this.vy = JUMP_V / 2
  }

  private dropJump() {
    if (!this.ducking || this.dropArmed || this.feet >= GROUND_Y - 0.4) return
    this.dropArmed = true
    if (this.vy < DROP_VY) this.vy = DROP_VY
  }

  private consumeJump() {
    const wantsJump = this.jumpHeld || this.jumpBufferTicks > 0
    if (!wantsJump || this.ducking) return
    if (this.feet < GROUND_Y - 0.4) return
    this.vy = JUMP_V
    this.feet = GROUND_Y - 0.2
    this.jumpBufferTicks = 0
    this.dropArmed = false
  }

  private shift(dt: number) {
    const dx = this.speed * dt
    this.travel += dx
    this.scroll += dx
    for (const obs of this.obstacles) obs.x -= dx
  }

  private shouldSpawn() {
    if (this.tick < CLEAR_TICKS) return false
    const first = this.obstacles[0]
    if (this.obstacles.length > 1 && first && first.x + first.geom.w > -8) return false
    const last = this.obstacles[this.obstacles.length - 1]
    if (!last) return true
    return last.x + last.geom.w + last.gap < VIEW_W
  }

  private nextRandom() {
    if (!this.rng) throw new Error("Semilla de simulación no inicializada")
    return this.rng()
  }

  private rollGap(width: number) {
    const pressure = gamePressure(this.runTime)
    const speedUnit = (this.speed / START_SPEED) * 6 * (1 - 0.38 * pressure)
    const margin = 120 * 0.6 * (1 - 0.5 * pressure)
    const min = (width * speedUnit + margin) * WORLD_SCALE
    const max = min * (1.5 - 0.25 * pressure)
    return min + this.nextRandom() * (max - min)
  }

  private spawn() {
    const kind = this.pickKind()
    const geom = HAZARD_GEOM[kind]
    const lifts = flightLifts(geom)
    const lift = !AIR_HAZARDS.has(kind)
      ? 0
      : this.nextRandom() < 0.62
        ? lifts.lowLift
        : lifts.highLift
    this.obstacles.push({
      kind,
      geom,
      x: VIEW_W + 6,
      y: GROUND_Y - lift - geom.h,
      gap: this.rollGap(geom.w),
    })
    this.lastKind = kind
  }

  private pickKind(): HazardId {
    if (this.travel < 280) return "tree-s"
    const canFly = this.speed > 64 && (this.lastKind === "" || !AIR_HAZARDS.has(this.lastKind))
    if (canFly && this.nextRandom() < 0.3 + 0.08 * gamePressure(this.runTime)) {
      const flyers: HazardId[] = ["flake", "star", "angel", "grinch"]
      return flyers[Math.floor(this.nextRandom() * flyers.length)] ?? "flake"
    }
    const roll = this.nextRandom()
    if (roll < 0.22) return "tree-s"
    if (roll < 0.44) return "tree-l"
    if (roll < 0.64) return "gift"
    if (roll < 0.82) return "chimney"
    return "deer"
  }

  private currentDinoGeom(): Geometry {
    if (this.ducking) return DINO_GEOM.duck
    if (this.feet < GROUND_Y - 0.8) return DINO_GEOM.jump
    return DINO_GEOM.run
  }

  private collides() {
    const geom = this.currentDinoGeom()
    const top = this.feet - geom.h
    const dino: Rect = {
      x: DINO_X + geom.box.x,
      y: top + geom.box.y,
      w: geom.box.w,
      h: geom.box.h,
    }
    for (const obs of this.obstacles) {
      const hazard: Rect = {
        x: obs.x + obs.geom.box.x,
        y: obs.y + obs.geom.box.y,
        w: obs.geom.box.w,
        h: obs.geom.box.h,
      }
      if (overlaps(dino, hazard)) return true
    }
    return false
  }
}

/** Graba cambios de entrada en formato delta-base36 compacto (`d:m,d:m,...`). */
export class ReplayRecorder {
  private lastTick = 0
  private lastHeld = 0
  private parts: string[] = []

  reset() {
    this.lastTick = 0
    this.lastHeld = 0
    this.parts = []
  }

  record(tick: number, jumpHeld: boolean, ducking: boolean, jumpPress: boolean) {
    const held = (jumpHeld ? INPUT_JUMP_HELD : 0) | (ducking ? INPUT_DUCK : 0)
    if (held === this.lastHeld && !jumpPress) return
    const delta = tick - this.lastTick
    if (delta <= 0) return
    const mask = held | (jumpPress ? INPUT_JUMP_PRESS : 0)
    this.parts.push(`${delta.toString(36)}:${mask}`)
    this.lastTick = tick
    this.lastHeld = held
  }

  export(ticks: number): ReplayPayload {
    return {
      ticks,
      events: this.parts.join(","),
    }
  }
}

export function decodeReplayEvents(encoded: string, maxTick: number): ReplayEvent[] | null {
  if (encoded.length > MAX_REPLAY_STRING_LEN) return null
  if (encoded.length === 0) return []
  const parts = encoded.split(",")
  if (parts.length > MAX_REPLAY_EVENTS) return null
  const events: ReplayEvent[] = []
  let tick = 0
  for (const part of parts) {
    const sep = part.indexOf(":")
    if (sep <= 0 || sep !== part.length - 2) return null
    const deltaStr = part.slice(0, sep)
    const maskStr = part.slice(sep + 1)
    if (!/^[0-9a-z]+$/.test(deltaStr)) return null
    const delta = Number.parseInt(deltaStr, 36)
    const mask = Number(maskStr)
    if (!Number.isInteger(delta) || delta < 1) return null
    if (!Number.isInteger(mask) || mask < 0 || mask > 7) return null
    tick += delta
    if (tick > maxTick) return null
    events.push({ tick, mask })
  }
  return events
}

export type ReplayAudit = {
  jumps: number
  jumpHoldMeanMs: number | null
  jumpHoldStdMs: number | null
  jumpLeadMeanMs: number | null
  jumpLeadStdMs: number | null
  jumpDistStdPx: number | null
  ducks: number
  duckHoldStdMs: number | null
}

export type VerifyResult =
  | { ok: true; score: number; ticks: number; eventsCount: number; diedAtEnd: boolean; audit: ReplayAudit }
  | { ok: false; reason: string; verifiedScore?: number; diedAtTick?: number; eventsCount?: number }

class RunningStats {
  count = 0
  private mean = 0
  private m2 = 0

  push(value: number) {
    this.count += 1
    const delta = value - this.mean
    this.mean += delta / this.count
    this.m2 += delta * (value - this.mean)
  }

  meanRounded() {
    if (this.count === 0) return null
    return Number(this.mean.toFixed(1))
  }

  stdRounded() {
    if (this.count === 0) return null
    const std = this.count > 1 ? Math.sqrt(this.m2 / (this.count - 1)) : 0
    return Number(std.toFixed(1))
  }
}

function nearestAheadObstacle(obstacles: SimObstacle[]) {
  const dinoLeft = DINO_X + DINO_GEOM.run.box.x
  for (const obs of obstacles) {
    if (obs.x + obs.geom.box.x + obs.geom.box.w > dinoLeft) return obs
  }
  return null
}

/**
 * Re-ejecuta la partida completa en el servidor con la semilla de la sesión.
 * Rechaza puntajes manipulados, God Mode, envíos directos sin jugar y entradas inhumanas.
 */
export function verifyReplay(
  seed: number,
  replay: unknown,
  reportedScore: number,
): VerifyResult {
  if (typeof replay !== "object" || replay === null) {
    return { ok: false, reason: "replay-missing" }
  }
  const data = replay as Record<string, unknown>
  const ticks = data.ticks
  const rawEvents = data.events
  if (typeof ticks !== "number" || !Number.isInteger(ticks) || ticks < TICKS_PER_POINT || ticks > MAX_REPLAY_TICKS) {
    return { ok: false, reason: "replay-ticks" }
  }
  if (typeof rawEvents !== "string") {
    return { ok: false, reason: "replay-events-type" }
  }
  const expectedScore = Math.floor(ticks / TICKS_PER_POINT)
  if (expectedScore !== reportedScore) {
    return { ok: false, reason: "score-tick-mismatch", verifiedScore: expectedScore }
  }

  const events = decodeReplayEvents(rawEvents, ticks)
  if (events === null) {
    return { ok: false, reason: "replay-decode" }
  }

  // Densidad de entradas inhumana: nadie alterna teclas > 30 veces/s sostenido en toda la partida.
  const durationSec = ticks / TICK_HZ
  if (durationSec >= 5 && events.length > durationSec * 30 + 40) {
    return { ok: false, reason: "replay-density", eventsCount: events.length }
  }

  const sim = new NavidadSim(seed)
  let jumpHeld = false
  let ducking = false
  let nextIdx = 0

  // Telemetría de naturalidad para auditoría (solo monitoreo, nunca bloquea).
  const jumpHoldMs = new RunningStats()
  const jumpLeadMs = new RunningStats()
  const jumpDistPx = new RunningStats()
  const duckHoldMs = new RunningStats()
  let jumpHoldStart = -1
  let duckHoldStart = -1
  let jumpLaunches = 0

  const finalizeAudit = (endTick: number): ReplayAudit => {
    if (jumpHoldStart > 0) jumpHoldMs.push((endTick - jumpHoldStart + 1) * TICK_DT * 1000)
    if (duckHoldStart > 0) duckHoldMs.push((endTick - duckHoldStart + 1) * TICK_DT * 1000)
    return {
      jumps: jumpLaunches,
      jumpHoldMeanMs: jumpHoldMs.meanRounded(),
      jumpHoldStdMs: jumpHoldMs.stdRounded(),
      jumpLeadMeanMs: jumpLeadMs.meanRounded(),
      jumpLeadStdMs: jumpLeadMs.stdRounded(),
      jumpDistStdPx: jumpDistPx.stdRounded(),
      ducks: duckHoldMs.count,
      duckHoldStdMs: duckHoldMs.stdRounded(),
    }
  }

  for (let t = 1; t <= ticks; t++) {
    let jumpPress = false
    if (nextIdx < events.length && events[nextIdx]?.tick === t) {
      const prevJumpHeld = jumpHeld
      const prevDucking = ducking
      const mask = events[nextIdx]?.mask ?? 0
      jumpHeld = (mask & INPUT_JUMP_HELD) !== 0
      ducking = (mask & INPUT_DUCK) !== 0
      jumpPress = (mask & INPUT_JUMP_PRESS) !== 0
      nextIdx += 1

      if (!prevJumpHeld && jumpHeld) {
        jumpHoldStart = t
      } else if (prevJumpHeld && !jumpHeld && jumpHoldStart > 0) {
        jumpHoldMs.push((t - jumpHoldStart) * TICK_DT * 1000)
        jumpHoldStart = -1
      }
      if (!prevDucking && ducking) {
        duckHoldStart = t
      } else if (prevDucking && !ducking && duckHoldStart > 0) {
        duckHoldMs.push((t - duckHoldStart) * TICK_DT * 1000)
        duckHoldStart = -1
      }
    }

    const prevVy = sim.vy
    const died = sim.stepTick(jumpHeld, ducking, jumpPress)

    if (prevVy >= 0 && sim.vy < 0) {
      jumpLaunches += 1
      const obs = nearestAheadObstacle(sim.obstacles)
      if (obs) {
        const dist = obs.x + obs.geom.box.x - (DINO_X + DINO_GEOM.run.box.x + DINO_GEOM.run.box.w)
        if (dist > 0 && dist < VIEW_W) {
          jumpDistPx.push(dist)
          jumpLeadMs.push((dist / sim.speed) * 1000)
        }
      }
    }

    if (died) {
      if (t === ticks) {
        if (sim.score !== reportedScore) {
          return { ok: false, reason: "score-mismatch", verifiedScore: sim.score, diedAtTick: t, eventsCount: events.length }
        }
        return {
          ok: true,
          score: sim.score,
          ticks,
          eventsCount: events.length,
          diedAtEnd: true,
          audit: finalizeAudit(t),
        }
      }
      return {
        ok: false,
        reason: "died-early",
        verifiedScore: sim.score,
        diedAtTick: t,
        eventsCount: events.length,
      }
    }
  }

  // Llegó vivo hasta el tick final (por ejemplo, terminó la corrida al ocultar pestaña).
  if (sim.score !== reportedScore) {
    return { ok: false, reason: "score-mismatch", verifiedScore: sim.score, eventsCount: events.length }
  }
  return {
    ok: true,
    score: sim.score,
    ticks,
    eventsCount: events.length,
    diedAtEnd: false,
    audit: finalizeAudit(ticks),
  }
}
