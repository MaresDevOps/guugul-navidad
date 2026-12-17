const BOARD_KEY = "guugul-navidad-board"

export const NAVIDAD_LOCAL = import.meta.env.VITE_NAVIDAD_LOCAL === "1"

type StoredEntry = {
  player_name: string
  contact: string
  score: number
  created_at: string
}

function readAll(): StoredEntry[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(BOARD_KEY) ?? "[]")
    return Array.isArray(value) ? (value as StoredEntry[]) : []
  } catch {
    return []
  }
}

function sortByScore(entries: StoredEntry[]) {
  return [...entries].sort((a, b) => b.score - a.score)
}

export function readLocalBoard() {
  return sortByScore(readAll())
    .slice(0, 15)
    .map(({ player_name, score, created_at }) => ({ player_name, score, created_at }))
}

export function saveLocalScore(playerName: string, contact: string, score: number) {
  const entries = readAll()
  const key = contact.trim().toLowerCase()
  const now = new Date().toISOString()
  const existing = entries.find((entry) => entry.contact === key)
  let improved = false
  if (!existing) {
    entries.push({ player_name: playerName, contact: key, score, created_at: now })
    improved = true
  } else if (score > existing.score) {
    Object.assign(existing, { player_name: playerName, score, created_at: now })
    improved = true
  }
  try {
    localStorage.setItem(BOARD_KEY, JSON.stringify(entries))
  } catch {
    /* navegador en modo privado */
  }
  const best = existing && !improved ? existing.score : score
  const rank = sortByScore(entries).findIndex((entry) => entry.contact === key) + 1
  return { improved, best, rank }
}
