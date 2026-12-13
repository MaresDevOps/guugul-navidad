export const NAVIDAD_NAME_KEY = "guugul-navidad-name"
export const NAVIDAD_CONTACT_KEY = "guugul-navidad-contact"
export const NAVIDAD_BEST_KEY = "guugul-navidad-best"

export function readLocal(key: string) {
  try {
    return localStorage.getItem(key) ?? ""
  } catch {
    return ""
  }
}

export function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* navegador en modo privado */
  }
}

export function readBest() {
  const value = Number(readLocal(NAVIDAD_BEST_KEY))
  if (!Number.isFinite(value) || value < 1) return 0
  return Math.floor(value)
}
