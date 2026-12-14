import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"

export type LeaderRow = {
  player_name: string
  score: number
  created_at: string
}

export type SavedScore = {
  improved: boolean
  best: number
  rank: number
}

export type SessionPeek = {
  startedAt: string
  used: boolean
}

export type StoredRecord = {
  score: number
  rank: number
}

export type NavidadStore = {
  createSession: () => Promise<{ id: string }>
  getSession: (id: string) => Promise<SessionPeek | null>
  consumeSession: (id: string) => Promise<{ startedAt: string } | null>
  releaseSession: (id: string) => Promise<void>
  recordFor: (contact: string) => Promise<StoredRecord | null>
  saveScore: (input: {
    playerName: string
    contact: string
    score: number
  }) => Promise<SavedScore>
  top: (limit: number) => Promise<LeaderRow[]>
}

export class LeaderboardNotConfigured extends Error {
  constructor() {
    super("Leaderboard sin configurar")
    this.name = "LeaderboardNotConfigured"
  }
}

type SessionRow = { id: string; startedAt: string; used: boolean }
type ScoreRow = {
  id: string
  playerName: string
  contact: string
  score: number
  createdAt: string
}
type FileDb = { sessions: SessionRow[]; scores: ScoreRow[] }

function quoteFilter(value: string) {
  // Las comillas tienen que llegar literales. Si se codifican como %22, PostgREST
  // no las ve, corta el valor en el primer punto (correos, @usuario.nombre) y el
  // filtro no encuentra la fila que sí existe.
  const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')
  return `"${encodeURIComponent(escaped)}"`
}

function byRank(a: { score: number; createdAt: string }, b: { score: number; createdAt: string }) {
  if (b.score !== a.score) return b.score - a.score
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
}

let chain: Promise<unknown> = Promise.resolve()

function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task)
  chain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

class FileStore implements NavidadStore {
  private file: string

  constructor(file = path.join(process.cwd(), "data", "navidad.json")) {
    this.file = file
  }

  createSession() {
    return exclusive(async () => {
      const db = await this.read()
      const cutoff = Date.now() - 24 * 60 * 60 * 1000
      db.sessions = db.sessions.filter((session) => Date.parse(session.startedAt) >= cutoff)
      const session: SessionRow = {
        id: randomUUID(),
        startedAt: new Date().toISOString(),
        used: false,
      }
      db.sessions.push(session)
      await this.write(db)
      return { id: session.id }
    })
  }

  getSession(id: string) {
    return exclusive(async () => {
      const db = await this.read()
      const session = db.sessions.find((item) => item.id === id)
      if (!session) return null
      return { startedAt: session.startedAt, used: session.used }
    })
  }

  consumeSession(id: string) {
    return exclusive(async () => {
      const db = await this.read()
      const session = db.sessions.find((item) => item.id === id)
      if (!session || session.used) return null
      session.used = true
      await this.write(db)
      return { startedAt: session.startedAt }
    })
  }

  releaseSession(id: string) {
    return exclusive(async () => {
      const db = await this.read()
      const session = db.sessions.find((item) => item.id === id)
      if (!session) return
      session.used = false
      await this.write(db)
    })
  }

  recordFor(contact: string) {
    return exclusive(async () => {
      const db = await this.read()
      const current = db.scores.find((row) => row.contact === contact)
      if (!current) return null
      const sorted = [...db.scores].sort(byRank)
      const index = sorted.findIndex((row) => row.contact === contact)
      return { score: current.score, rank: index + 1 }
    })
  }

  saveScore(input: { playerName: string; contact: string; score: number }) {
    return exclusive(async () => {
      const db = await this.read()
      const now = new Date().toISOString()
      const current = db.scores.find((row) => row.contact === input.contact)
      let improved = false
      let best = input.score
      if (current && current.score >= input.score) {
        best = current.score
      } else if (current) {
        current.playerName = input.playerName
        current.score = input.score
        current.createdAt = now
        improved = true
      } else {
        db.scores.push({
          id: randomUUID(),
          playerName: input.playerName,
          contact: input.contact,
          score: input.score,
          createdAt: now,
        })
        improved = true
      }
      await this.write(db)
      const sorted = [...db.scores].sort(byRank)
      const index = sorted.findIndex((row) => row.contact === input.contact)
      return { improved, best, rank: index + 1 }
    })
  }

  top(limit: number) {
    return exclusive(async () => {
      const db = await this.read()
      return [...db.scores]
        .sort(byRank)
        .slice(0, limit)
        .map((row) => ({
          player_name: row.playerName,
          score: row.score,
          created_at: row.createdAt,
        }))
    })
  }

  private async read(): Promise<FileDb> {
    try {
      const raw = await readFile(this.file, "utf8")
      const parsed = JSON.parse(raw) as Partial<FileDb>
      return {
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        scores: Array.isArray(parsed.scores) ? parsed.scores : [],
      }
    } catch {
      return { sessions: [], scores: [] }
    }
  }

  private async write(db: FileDb) {
    await mkdir(path.dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify(db), "utf8")
    try {
      await rename(tmp, this.file)
    } catch (error) {
      await rm(tmp, { force: true })
      throw error
    }
  }
}

class SupabaseStore implements NavidadStore {
  private url: string
  private key: string

  constructor(url: string, key: string) {
    this.url = url
    this.key = key
  }

  async createSession() {
    await this.prune().catch((error: unknown) => {
      console.error("No se pudieron limpiar sesiones viejas", error)
    })
    const res = await this.request("game_sessions", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: "{}",
    })
    if (!res.ok) throw new Error(`Supabase sesión ${res.status}`)
    const rows = (await res.json()) as { id?: string }[]
    const id = rows[0]?.id
    if (!id) throw new Error("Supabase no devolvió la sesión")
    return { id }
  }

  async getSession(id: string) {
    const res = await this.request(`game_sessions?id=eq.${id}&select=started_at,used`)
    if (!res.ok) throw new Error(`Supabase sesión ${res.status}`)
    const rows = (await res.json()) as { started_at?: string; used?: boolean }[]
    const row = rows[0]
    if (!row?.started_at || typeof row.used !== "boolean") return null
    return { startedAt: row.started_at, used: row.used }
  }

  async consumeSession(id: string) {
    const res = await this.request(`game_sessions?id=eq.${id}&used=eq.false`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ used: true }),
    })
    if (!res.ok) throw new Error(`Supabase sesión ${res.status}`)
    const rows = (await res.json()) as { started_at?: string }[]
    const startedAt = rows[0]?.started_at
    if (!startedAt) return null
    return { startedAt }
  }

  async releaseSession(id: string) {
    const res = await this.request(`game_sessions?id=eq.${id}&used=eq.true`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ used: false }),
    })
    if (!res.ok) throw new Error(`Supabase sesión ${res.status}`)
  }

  async recordFor(contact: string) {
    const existing = await this.findContact(contact)
    if (!existing) return null
    let rank = 0
    try {
      rank = await this.rankOf(existing.score, existing.createdAt)
    } catch (error) {
      console.error("No se pudo calcular el puesto", error)
    }
    return { score: existing.score, rank }
  }

  async saveScore(input: { playerName: string; contact: string; score: number }) {
    const existing = await this.findContact(input.contact)
    const now = new Date().toISOString()
    let best = input.score
    let createdAt = now
    let improved = false

    if (existing && existing.score >= input.score) {
      best = existing.score
      createdAt = existing.createdAt
    } else if (existing) {
      await this.patchScore(existing.id, input.playerName, input.score, now)
      improved = true
    } else {
      const inserted = await this.insertScore(input, now)
      if (inserted === "conflict") {
        const again = await this.findContact(input.contact)
        if (!again) throw new Error("No se pudo guardar el contacto")
        if (again.score >= input.score) {
          best = again.score
          createdAt = again.createdAt
        } else {
          await this.patchScore(again.id, input.playerName, input.score, now)
          improved = true
        }
      } else {
        improved = true
        createdAt = inserted
      }
    }

    let rank = 0
    try {
      rank = await this.rankOf(best, createdAt)
    } catch (error) {
      console.error("No se pudo calcular el puesto", error)
    }
    return { improved, best, rank }
  }

  async top(limit: number) {
    const res = await this.request(
      `leaderboard?select=player_name,score,created_at&order=score.desc,created_at.asc&limit=${limit}`,
    )
    if (!res.ok) throw new Error(`Supabase tabla ${res.status}`)
    const rows = (await res.json()) as {
      player_name?: string
      score?: number
      created_at?: string
    }[]
    return rows
      .filter(
        (row) =>
          typeof row.player_name === "string" &&
          typeof row.score === "number" &&
          typeof row.created_at === "string",
      )
      .map((row) => ({
        player_name: row.player_name ?? "",
        score: row.score ?? 0,
        created_at: row.created_at ?? "",
      }))
  }

  private async findContact(contact: string) {
    const filters = [
      `contact=eq.${quoteFilter(contact)}`,
      `contact=eq.${encodeURIComponent(contact)}`,
      `contact=in.(${quoteFilter(contact)})`,
    ]
    const seen: string[] = []
    for (const filter of filters) {
      const res = await this.request(`leaderboard?${filter}&select=id,score,created_at&limit=1`)
      const text = await res.text()
      seen.push(`${res.status} ${text.slice(0, 160)}`)
      if (!res.ok) continue
      let rows: { id?: string; score?: number | string; created_at?: string }[] = []
      try {
        const parsed = JSON.parse(text) as unknown
        if (Array.isArray(parsed)) rows = parsed
      } catch {
        continue
      }
      const row = rows[0]
      const score = typeof row?.score === "number" ? row.score : Number(row?.score)
      if (row?.id && Number.isInteger(score) && row.created_at) {
        return { id: row.id, score, createdAt: row.created_at }
      }
    }
    throw new Error(`lookup ${seen.join(" | ")}`)
  }

  private async insertScore(
    input: { playerName: string; contact: string; score: number },
    createdAt: string,
  ): Promise<string | "conflict"> {
    const res = await this.request("leaderboard", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        player_name: input.playerName,
        contact: input.contact,
        score: input.score,
        created_at: createdAt,
      }),
    })
    if (res.status === 409) return "conflict"
    if (!res.ok) throw new Error(`Supabase alta ${res.status}`)
    const rows = (await res.json()) as { created_at?: string }[]
    return rows[0]?.created_at ?? createdAt
  }

  private async patchScore(id: string, playerName: string, score: number, createdAt: string) {
    const res = await this.request(`leaderboard?id=eq.${id}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        player_name: playerName,
        score,
        created_at: createdAt,
      }),
    })
    if (!res.ok) throw new Error(`Supabase actualización ${res.status}`)
  }

  private async rankOf(score: number, createdAt: string) {
    const better = await this.count(`score=gt.${score}`)
    let earlier = 0
    try {
      earlier = await this.count(`and=(score.eq.${score},created_at.lt.${quoteFilter(createdAt)})`)
    } catch (error) {
      console.error(error)
    }
    return better + earlier + 1
  }

  private async count(filter: string) {
    const res = await this.request(`leaderboard?${filter}&select=id`, {
      headers: { Prefer: "count=exact", Range: "0-0" },
    })
    if (!res.ok) throw new Error(`Supabase conteo ${res.status}`)
    const total = Number((res.headers.get("content-range") ?? "").split("/")[1])
    if (!Number.isFinite(total)) throw new Error("Conteo sin content-range")
    return total
  }

  private async prune() {
    const usedCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const openCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const used = await this.request(
      `game_sessions?used=eq.true&started_at=lt.${quoteFilter(usedCutoff)}`,
      { method: "DELETE" },
    )
    if (!used.ok) throw new Error(`Supabase limpieza ${used.status}`)
    const open = await this.request(
      `game_sessions?used=eq.false&started_at=lt.${quoteFilter(openCutoff)}`,
      { method: "DELETE" },
    )
    if (!open.ok) throw new Error(`Supabase limpieza ${open.status}`)
  }

  private async request(pathAndQuery: string, init: RequestInit = {}) {
    const root = this.url.replace(/\/+$/, "").replace(/\/rest\/v1$/, "")
    const headers = new Headers(init.headers)
    headers.set("apikey", this.key)
    // Las claves sb_secret_ no son JWT. PostgREST rechaza el Bearer con Invalid JWT.
    if (!this.key.startsWith("sb_")) headers.set("Authorization", `Bearer ${this.key}`)
    headers.set("Accept", "application/json")
    if (init.body !== undefined) headers.set("Content-Type", "application/json")
    return fetch(`${root}/rest/v1/${pathAndQuery}`, { ...init, headers })
  }
}

class UnconfiguredStore implements NavidadStore {
  createSession(): Promise<{ id: string }> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
  getSession(): Promise<SessionPeek | null> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
  consumeSession(): Promise<{ startedAt: string } | null> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
  releaseSession(): Promise<void> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
  recordFor(): Promise<StoredRecord | null> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
  saveScore(): Promise<SavedScore> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
  top(): Promise<LeaderRow[]> {
    return Promise.reject(new LeaderboardNotConfigured())
  }
}

let store: NavidadStore | null = null

export function getStore() {
  if (store) return store
  const url = process.env.SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (url && key) store = new SupabaseStore(url, key)
  else if (process.env.VERCEL) store = new UnconfiguredStore()
  else store = new FileStore()
  return store
}
