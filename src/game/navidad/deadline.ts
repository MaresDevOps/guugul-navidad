/** 31 de diciembre 00:00, hora del centro de México. El 30 sigue abierto hasta las 11:59 p.m. */
export const NAVIDAD_CLOSES_AT = Date.parse("2026-12-31T06:00:00.000Z")

export function navidadClosed(now = Date.now()) {
  return now >= NAVIDAD_CLOSES_AT
}
