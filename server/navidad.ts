import { createHmac } from "node:crypto"
import { SIM_VERSION, verifyReplay } from "./navidad-sim.js"
import { LeaderboardNotConfigured, getStore } from "./navidad-store.js"

/** 31 de diciembre 00:00, hora del centro de México. El 30 sigue abierto hasta las 11:59 p.m. */
const CHALLENGE_CLOSES_AT = Date.parse("2026-12-31T06:00:00.000Z")
const CLOSED_MESSAGE = "El reto cerró el 30 de diciembre a las 11:59 p.m."

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const HANDLE_RE = /^[a-zA-Z0-9._]{2,30}$/
const MAX_SCORE = 90_000
const MAX_SESSION_AGE_SECONDS = 4 * 60 * 60
const AUDIT_LOG_MIN_SCORE = 10_000

function seedSecret() {
  return (
    process.env.NAVIDAD_SEED_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "guugul-navidad-dev-seed"
  )
}

/** Deriva una semilla uint32 impredecible desde el sessionId sin requerir columnas extra en DB. */
export function deriveSessionSeed(sessionId: string): number {
  const digest = createHmac("sha256", seedSecret())
    .update(`navidad-seed:v${SIM_VERSION}:${sessionId.toLowerCase()}`)
    .digest()
  return digest.readUInt32BE(0) || 1
}

const buckets = new Map<string, { count: number; reset: number }>()

export type ApiResult = { status: number; json: Record<string, unknown> }

export function clientIp(
  headers: { [key: string]: string | string[] | undefined },
  fallback = "unknown",
) {
  const forwarded = headers["x-forwarded-for"]
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded
  if (value && value.length > 0) return value.split(",")[0]?.trim() || fallback
  return fallback || "unknown"
}

function limited(ip: string, max: number, windowMs: number) {
  const now = Date.now()
  if (buckets.size > 2000) {
    for (const [key, bucket] of buckets) {
      if (bucket.reset < now) buckets.delete(key)
    }
  }
  const bucket = buckets.get(ip)
  if (!bucket || bucket.reset < now) {
    buckets.set(ip, { count: 1, reset: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > max
}

function stripHidden(value: string) {
  let next = ""
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0
    const hidden =
      code <= 31 ||
      code === 127 ||
      (code >= 0x200b && code <= 0x200d) ||
      code === 0xfeff
    if (!hidden) next += char
  }
  return next
}

export function sanitizePlayerName(value: unknown) {
  if (typeof value !== "string") return null
  const cleaned = stripHidden(value.normalize("NFKC")).replace(/\s+/g, " ").trim()
  if ([...cleaned].length < 1 || [...cleaned].length > 20) return null
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .'_-]*$/u.test(cleaned)) return null
  return cleaned
}

export function sanitizeContact(value: unknown) {
  if (typeof value !== "string") return null
  const cleaned = value.normalize("NFKC").trim()
  if (cleaned.length < 2 || cleaned.length > 80) return null
  if (/[\s<>"'`]/.test(cleaned)) return null
  if (EMAIL_RE.test(cleaned)) return cleaned.toLowerCase()
  const handle = cleaned.startsWith("@") ? cleaned.slice(1) : cleaned
  if (!HANDLE_RE.test(handle)) return null
  return `@${handle.toLowerCase()}`
}

export function parseScore(value: unknown) {
  if (typeof value !== "number" || !Number.isInteger(value)) return null
  if (value < 1 || value > MAX_SCORE) return null
  return value
}

export function scoreWithinTime(startedAtIso: string, score: number, now = Date.now()) {
  const started = Date.parse(startedAtIso)
  if (!Number.isFinite(started)) {
    return { ok: false as const, reason: "invalid-start" as const, elapsedSeconds: 0 }
  }
  const elapsedSeconds = Math.max(0, (now - started) / 1000)
  if (elapsedSeconds > MAX_SESSION_AGE_SECONDS) {
    return { ok: false as const, reason: "expired" as const, elapsedSeconds }
  }
  // El juego suma exactamente 10 pts/s. Se da margen de +2.5 s y +3% por reloj/red,
  // pero se bloquea speedhack y envío adelantado.
  if (score > (elapsedSeconds + 2.5) * 10.3) {
    return { ok: false as const, reason: "too-fast" as const, elapsedSeconds }
  }
  // Cota superior de tiempo real: 25% extra + 5 minutos para llenar el formulario tras morir.
  const expectedSeconds = score / 10
  if (elapsedSeconds > expectedSeconds * 1.25 + 300) {
    return { ok: false as const, reason: "too-slow" as const, elapsedSeconds }
  }
  return { ok: true as const, elapsedSeconds }
}

function errorDetail(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function fail(error: unknown, fallback: string, retryable = false): ApiResult {
  if (error instanceof LeaderboardNotConfigured) {
    return {
      status: 503,
      json: {
        error:
          "La tabla todavía no está conectada. Falta SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.",
      },
    }
  }
  console.error(error)
  const detail = errorDetail(error)
  const status = detail.match(/ (\d{3})$/)?.[1]
  return {
    status: 500,
    json: { error: status ? `${fallback} (${status})` : fallback, retryable },
  }
}

function savedOk(saved: { improved: boolean; best: number; rank: number }): ApiResult {
  return {
    status: 200,
    json: {
      ok: true,
      improved: saved.improved,
      best: saved.best,
      rank: saved.rank,
    },
  }
}

async function replayIfSaved(
  contact: string,
  score: number,
): Promise<ApiResult | null> {
  const existing = await getStore().recordFor(contact)
  if (!existing || existing.score < score) return null
  return savedOk({ improved: false, best: existing.score, rank: existing.rank })
}

export async function startNavidad(ip: string): Promise<ApiResult> {
  if (Date.now() >= CHALLENGE_CLOSES_AT) {
    return { status: 403, json: { error: CLOSED_MESSAGE } }
  }
  if (limited(ip, 30, 60_000)) {
    return { status: 429, json: { error: "Demasiados intentos. Espera un momento." } }
  }
  try {
    const session = await getStore().createSession()
    const seed = deriveSessionSeed(session.id)
    console.info("[navidad/start]", { sessionId: session.id, used: false, version: SIM_VERSION })
    return { status: 200, json: { sessionId: session.id, seed, version: SIM_VERSION } }
  } catch (error) {
    console.error("[navidad/start]", { error: errorDetail(error) })
    return fail(error, "No se pudo iniciar la partida.")
  }
}

export async function submitNavidad(body: unknown, ip: string): Promise<ApiResult> {
  if (Date.now() >= CHALLENGE_CLOSES_AT) {
    return { status: 403, json: { error: CLOSED_MESSAGE } }
  }
  if (limited(ip, 20, 60_000)) {
    return { status: 429, json: { error: "Demasiados intentos. Espera un momento." } }
  }
  if (typeof body !== "object" || body === null) {
    return { status: 400, json: { error: "Faltan los datos de la partida." } }
  }
  const payload = body as Record<string, unknown>
  const sessionId = typeof payload.sessionId === "string" ? payload.sessionId.toLowerCase() : ""
  const playerName = sanitizePlayerName(payload.playerName)
  const contact = sanitizeContact(payload.contact)
  const score = parseScore(payload.score)
  const version = payload.version

  if (version !== SIM_VERSION) {
    console.info("[navidad/submit]", {
      sessionId,
      score,
      version: version ?? null,
      outcome: "outdated-version",
    })
    return {
      status: 400,
      json: { error: "El juego se actualizó. Recarga la página y juega una partida nueva." },
    }
  }
  if (!UUID_RE.test(sessionId)) {
    return { status: 400, json: { error: "La partida no es válida." } }
  }
  if (!playerName) {
    return {
      status: 400,
      json: { error: "El nombre debe tener entre 1 y 20 caracteres, con letras o números." },
    }
  }
  if (!contact) {
    return { status: 400, json: { error: "Escribe un Instagram (@usuario) o un correo." } }
  }
  if (score === null) {
    return { status: 400, json: { error: "El puntaje no es válido." } }
  }

  let used: boolean | null = null
  let elapsedSeconds: number | undefined
  let retryable = true
  const store = getStore()
  try {
    const session = await store.getSession(sessionId)
    if (!session) {
      console.info("[navidad/submit]", {
        sessionId,
        score,
        elapsedSeconds: null,
        used: null,
        outcome: "missing",
      })
      return { status: 400, json: { error: "Esta partida ya fue registrada o no existe." } }
    }
    used = session.used
    const timing = scoreWithinTime(session.startedAt, score)
    elapsedSeconds = timing.elapsedSeconds
    const ratio = elapsedSeconds > 0 ? Number((score / elapsedSeconds).toFixed(2)) : null
    console.info("[navidad/submit]", { sessionId, score, elapsedSeconds, ratio, used })

    if (!timing.ok) {
      console.info("[navidad/submit]", {
        sessionId,
        score,
        elapsedSeconds,
        ratio,
        used,
        outcome: `timing-${timing.reason}`,
      })
      const message =
        timing.reason === "expired" || timing.reason === "too-slow"
          ? "La partida expiró. Juega de nuevo para registrarla."
          : "El puntaje no coincide con la duración de la partida."
      return { status: 400, json: { error: message } }
    }

    const seed = deriveSessionSeed(sessionId)
    const verified = verifyReplay(seed, payload.replay, score)
    if (!verified.ok) {
      console.info("[navidad/submit]", {
        sessionId,
        score,
        elapsedSeconds,
        ratio,
        used,
        outcome: `replay-${verified.reason}`,
        verifiedScore: verified.verifiedScore ?? null,
        diedAtTick: verified.diedAtTick ?? null,
        eventsCount: verified.eventsCount ?? null,
      })
      return { status: 400, json: { error: "No pudimos verificar esta partida. Juega de nuevo." } }
    }

    const verifiedScore = verified.score

    if (session.used) {
      const replay = await replayIfSaved(contact, verifiedScore)
      if (replay) {
        console.info("[navidad/submit]", {
          sessionId,
          score: verifiedScore,
          elapsedSeconds,
          ratio,
          used: true,
          outcome: "idempotent",
          best: replay.json.best,
        })
        return replay
      }
      console.info("[navidad/submit]", {
        sessionId,
        score: verifiedScore,
        elapsedSeconds,
        ratio,
        used: true,
        outcome: "already-used",
      })
      return { status: 400, json: { error: "Esta partida ya fue registrada o no existe." } }
    }

    const consumed = await store.consumeSession(sessionId)
    if (!consumed) {
      const replay = await replayIfSaved(contact, verifiedScore)
      if (replay) {
        console.info("[navidad/submit]", {
          sessionId,
          score: verifiedScore,
          elapsedSeconds,
          ratio,
          used: true,
          outcome: "idempotent-race",
          best: replay.json.best,
        })
        return replay
      }
      console.info("[navidad/submit]", {
        sessionId,
        score: verifiedScore,
        elapsedSeconds,
        ratio,
        used: true,
        outcome: "already-used",
      })
      return { status: 400, json: { error: "Esta partida ya fue registrada o no existe." } }
    }

    try {
      const saved = await store.saveScore({ playerName, contact, score: verifiedScore })
      console.info("[navidad/submit]", {
        sessionId,
        score: verifiedScore,
        elapsedSeconds,
        ratio,
        ticks: verified.ticks,
        eventsCount: verified.eventsCount,
        diedAtEnd: verified.diedAtEnd,
        ...(verifiedScore > AUDIT_LOG_MIN_SCORE ? { audit: verified.audit } : {}),
        used: true,
        outcome: "saved",
        improved: saved.improved,
        best: saved.best,
      })
      return savedOk(saved)
    } catch (error) {
      try {
        await store.releaseSession(sessionId)
      } catch (releaseError) {
        retryable = false
        console.error("[navidad/submit]", {
          sessionId,
          score,
          elapsedSeconds,
          used: true,
          error: errorDetail(releaseError),
          outcome: "release-failed",
        })
      }
      throw error
    }
  } catch (error) {
    console.error("[navidad/submit]", {
      sessionId,
      score,
      elapsedSeconds: elapsedSeconds ?? null,
      used,
      error: errorDetail(error),
    })
    return fail(error, "No se pudo guardar el récord.", retryable)
  }
}

export async function leaderboardNavidad(): Promise<ApiResult> {
  try {
    const entries = await getStore().top(15)
    return { status: 200, json: { entries } }
  } catch (error) {
    return fail(error, "No se pudo cargar la tabla.")
  }
}
