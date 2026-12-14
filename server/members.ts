import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

export type MemberInput = {
  name: string
  email: string
  phone: string
  university: string
  plantel: string
  career: string
  semester: string
  emailSent: boolean
  whatsappSent: boolean
  createdAt?: string
}

type Member = MemberInput & { id: string; createdAt: string }

const dataDir = process.env.VERCEL
  ? path.join("/tmp", "guugul-data")
  : path.resolve(process.cwd(), "data")
const membersFile = path.join(dataDir, "members.json")

let writeQueue: Promise<void> = Promise.resolve()

function supabaseEnv() {
  const url = process.env.SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return null
  return { url, key }
}

function quoteFilter(value: string) {
  return encodeURIComponent(`"${value.replaceAll('"', "")}"`)
}

async function supabaseRequest(pathAndQuery: string, init: RequestInit = {}) {
  const env = supabaseEnv()
  if (!env) throw new Error("Supabase sin configurar")
  const root = env.url.replace(/\/+$/, "").replace(/\/rest\/v1$/, "")
  const headers = new Headers(init.headers)
  headers.set("apikey", env.key)
  if (!env.key.startsWith("sb_")) headers.set("Authorization", `Bearer ${env.key}`)
  headers.set("Accept", "application/json")
  if (init.body !== undefined) headers.set("Content-Type", "application/json")
  const res = await fetch(`${root}/rest/v1/${pathAndQuery}`, { ...init, headers })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new Error(`Supabase miembros ${res.status} ${detail.slice(0, 180)}`)
  }
  return res
}

function rowFromInput(input: MemberInput, createdAt: string) {
  return {
    name: input.name,
    email: input.email.toLowerCase(),
    phone: input.phone,
    university: input.university,
    plantel: input.plantel,
    career: input.career,
    semester: input.semester,
    consent: true,
    created_at: createdAt,
    email_sent: input.emailSent,
    whatsapp_sent: input.whatsappSent,
  }
}

async function upsertSupabase(input: MemberInput) {
  const email = input.email.toLowerCase()
  const res = await supabaseRequest(
    `members?email=eq.${quoteFilter(email)}&select=id,created_at&limit=1`,
  )
  const rows = (await res.json()) as { id?: string; created_at?: string }[]
  const existing = rows[0]
  if (existing?.id) {
    await supabaseRequest(`members?id=eq.${existing.id}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        name: input.name,
        phone: input.phone,
        university: input.university,
        plantel: input.plantel,
        career: input.career,
        semester: input.semester,
        email_sent: input.emailSent,
        whatsapp_sent: input.whatsappSent,
      }),
    })
    return
  }
  await supabaseRequest("members", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(rowFromInput(input, input.createdAt ?? new Date().toISOString())),
  })
}

async function insertNewSupabase(rows: MemberInput[]) {
  let inserted = 0
  for (let index = 0; index < rows.length; index += 50) {
    const batch = rows.slice(index, index + 50).map((row) =>
      rowFromInput(row, row.createdAt ?? new Date().toISOString()),
    )
    const res = await supabaseRequest("members?on_conflict=email", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify(batch),
    })
    const saved = (await res.json()) as unknown[]
    inserted += Array.isArray(saved) ? saved.length : 0
  }
  return { inserted, skipped: rows.length - inserted }
}

async function readMembers(): Promise<Member[]> {
  try {
    const raw = await readFile(membersFile, "utf8")
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Member[]) : []
  } catch {
    return []
  }
}

async function writeMembers(members: Member[]) {
  await mkdir(dataDir, { recursive: true })
  await writeFile(membersFile, `${JSON.stringify(members, null, 2)}\n`, "utf8")
}

function enqueueSave(task: (members: Member[]) => Member[] | Promise<Member[]>) {
  const run = writeQueue.then(async () => {
    const current = await readMembers()
    const next = await task(current)
    await writeMembers(next)
  })
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

async function upsertFile(input: MemberInput) {
  await enqueueSave((members) => {
    const email = input.email.toLowerCase()
    const existing = members.find((member) => member.email === email)
    if (existing) {
      return members.map((member) =>
        member.id === existing.id
          ? {
              ...existing,
              name: input.name,
              phone: input.phone,
              university: input.university,
              plantel: input.plantel,
              career: input.career,
              semester: input.semester,
              emailSent: input.emailSent,
              whatsappSent: input.whatsappSent,
            }
          : member,
      )
    }
    const saved: Member = {
      id: crypto.randomUUID(),
      name: input.name,
      email,
      phone: input.phone,
      university: input.university,
      plantel: input.plantel,
      career: input.career,
      semester: input.semester,
      createdAt: input.createdAt ?? new Date().toISOString(),
      emailSent: input.emailSent,
      whatsappSent: input.whatsappSent,
    }
    return [...members, saved]
  })
}

async function insertNewFile(rows: MemberInput[]) {
  let inserted = 0
  await enqueueSave((members) => {
    const seen = new Set(members.map((member) => member.email))
    const next = [...members]
    for (const input of rows) {
      const email = input.email.toLowerCase()
      if (seen.has(email)) continue
      seen.add(email)
      inserted += 1
      next.push({
        id: crypto.randomUUID(),
        name: input.name,
        email,
        phone: input.phone,
        university: input.university,
        plantel: input.plantel,
        career: input.career,
        semester: input.semester,
        createdAt: input.createdAt ?? new Date().toISOString(),
        emailSent: input.emailSent,
        whatsappSent: input.whatsappSent,
      })
    }
    return next
  })
  return { inserted, skipped: rows.length - inserted }
}

export async function upsertMember(input: MemberInput) {
  if (supabaseEnv()) await upsertSupabase(input)
  else if (process.env.VERCEL) throw new Error("Supabase sin configurar")
  else await upsertFile(input)
}

/** Inserta altas viejas. Si el correo ya existe, deja esa fila como está. */
export async function insertMembersIfNew(rows: MemberInput[]) {
  if (rows.length === 0) return { inserted: 0, skipped: 0 }
  if (supabaseEnv()) return insertNewSupabase(rows)
  if (process.env.VERCEL) throw new Error("Supabase sin configurar")
  return insertNewFile(rows)
}
