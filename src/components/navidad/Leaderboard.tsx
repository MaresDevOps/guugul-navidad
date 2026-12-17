import { useEffect, useState } from "react"
import { NAVIDAD_LOCAL, readLocalBoard } from "@/game/navidad/localBoard"

export type LeaderEntry = {
  player_name: string
  score: number
  created_at: string
}

const MEDALS = ["🥇", "🥈", "🥉"]

function formatWhen(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

export function Leaderboard({
  refreshKey,
  highlight,
}: {
  refreshKey: number
  highlight: { name: string; score: number } | null
}) {
  const [entries, setEntries] = useState<LeaderEntry[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let timer = 0

    async function load() {
      if (NAVIDAD_LOCAL) {
        setEntries(readLocalBoard())
        return
      }
      try {
        const res = await fetch("/api/navidad/leaderboard", { signal: controller.signal })
        if (!res.ok) throw new Error("tabla")
        const data = (await res.json()) as { entries?: LeaderEntry[] }
        setEntries(Array.isArray(data.entries) ? data.entries : [])
        setFailed(false)
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
        if (error instanceof Error && error.name === "AbortError") return
        setFailed(true)
      }
    }

    void load()
    timer = window.setInterval(() => void load(), 12000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [refreshKey])

  return (
    <section id="tabla-navidad" className="mt-8 scroll-mt-28">
      <h2 className="text-2xl font-bold tracking-tight">Top 15</h2>
      <p className="mt-2 font-sans text-sm leading-relaxed text-slate-600">
        Un récord por persona. Si repites el mismo Instagram o correo, solo se
        actualiza cuando superas tu marca. El contacto no aparece aquí.
      </p>
      {entries === null && !failed ? (
        <p className="mt-6 font-sans text-sm text-slate-500">Cargando récords…</p>
      ) : null}
      {failed && entries === null ? (
        <p className="mt-6 font-sans text-sm text-google-red">No se pudo cargar la tabla.</p>
      ) : null}
      {entries && entries.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-black/10 px-4 py-8 text-center font-sans text-sm text-slate-600">
          Todavía no hay récords. La primera partida puede ser la tuya.
        </p>
      ) : null}
      {entries && entries.length > 0 ? (
        <div className="mt-4 overflow-hidden rounded-2xl border border-black/8">
          <table className="w-full text-left font-sans text-sm">
            <caption className="sr-only">Mejores 15 puntajes del dinosaurio de Navidad</caption>
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-3 font-medium">#</th>
                <th className="px-3 py-3 font-medium">Jugador</th>
                <th className="px-3 py-3 text-right font-medium">Puntos</th>
                <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">Cuando</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const rank = index + 1
                const mine =
                  highlight !== null &&
                  highlight.name === entry.player_name &&
                  highlight.score === entry.score
                const tone =
                  rank === 1
                    ? "bg-google-yellow/15"
                    : rank === 2
                      ? "bg-slate-50"
                      : rank === 3
                        ? "bg-google-green/10"
                        : ""
                return (
                  <tr key={`${entry.player_name}-${entry.created_at}-${entry.score}`} className={tone}>
                    <td className="px-3 py-3 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        {MEDALS[index] ?? rank}
                      </span>
                    </td>
                    <td className="max-w-[10rem] truncate px-3 py-3 font-medium text-slate-900">
                      {entry.player_name}
                      {mine ? <span className="ml-2 text-xs font-normal text-google-blue">tú</span> : null}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">
                      {entry.score.toLocaleString("es-MX")}
                    </td>
                    <td className="hidden px-3 py-3 text-right text-slate-500 sm:table-cell">
                      {formatWhen(entry.created_at)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}
