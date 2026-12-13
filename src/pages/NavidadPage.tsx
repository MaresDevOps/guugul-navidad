import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { ColorBar } from "@/components/layout/ColorBar"
import { Footer } from "@/components/layout/Footer"
import { Navbar } from "@/components/layout/Navbar"
import { DinoGame, type DinoGameHandle } from "@/components/navidad/DinoGame"
import { Leaderboard } from "@/components/navidad/Leaderboard"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  NAVIDAD_CONTACT_KEY,
  NAVIDAD_NAME_KEY,
  readLocal,
  writeLocal,
} from "@/game/navidad/storage"
import { NAVIDAD_CLOSES_AT, navidadClosed } from "@/game/navidad/deadline"

type SaveResult = {
  improved?: boolean
  best?: number
  rank?: number
}

export default function NavidadPage() {
  const gameRef = useRef<DinoGameHandle | null>(null)
  const sessionRef = useRef<Promise<string | null> | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [finalScore, setFinalScore] = useState(0)
  const [playerName, setPlayerName] = useState(() => readLocal(NAVIDAD_NAME_KEY))
  const [contact, setContact] = useState(() => readLocal(NAVIDAD_CONTACT_KEY))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [result, setResult] = useState<SaveResult | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [closed, setClosed] = useState(navidadClosed)

  useEffect(() => {
    writeLocal(NAVIDAD_NAME_KEY, playerName)
  }, [playerName])

  useEffect(() => {
    writeLocal(NAVIDAD_CONTACT_KEY, contact)
  }, [contact])

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    dialogRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setModalOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener("keydown", onKey)
    }
  }, [modalOpen])

  useEffect(() => {
    if (closed) return
    const wait = NAVIDAD_CLOSES_AT - Date.now()
    const timer = window.setTimeout(() => setClosed(true), wait)
    return () => window.clearTimeout(timer)
  }, [closed])

  function handleStart() {
    if (navidadClosed()) {
      setClosed(true)
      return
    }
    setFormError(null)
    setResult(null)
    sessionRef.current = fetch("/api/navidad/start", { method: "POST" })
      .then(async (res) => {
        if (!res.ok) return null
        const data = (await res.json()) as { sessionId?: unknown }
        return typeof data.sessionId === "string" ? data.sessionId : null
      })
      .catch(() => null)
  }

  function handleEnd(score: number) {
    setFinalScore(score)
    setFormError(null)
    setResult(null)
    setModalOpen(true)
  }

  function playAgain() {
    setModalOpen(false)
    gameRef.current?.restart()
  }

  function showTable() {
    setModalOpen(false)
    window.setTimeout(() => {
      document.getElementById("tabla-navidad")?.scrollIntoView({ behavior: "smooth", block: "start" })
    }, 50)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving || result) return
    setFormError(null)
    const name = playerName.trim()
    const contactValue = contact.trim()
    if ([...name].length < 1 || [...name].length > 20) {
      setFormError("El nombre debe tener entre 1 y 20 caracteres.")
      return
    }
    if (contactValue.length < 2) {
      setFormError("Escribe un Instagram (@usuario) o un correo.")
      return
    }
    const sessionPromise = sessionRef.current
    setSaving(true)
    try {
      const sessionId = await sessionPromise
      if (!sessionId) {
        setFormError("No pudimos validar esta partida. Juega de nuevo para registrarla.")
        return
      }
      const res = await fetch("/api/navidad/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          score: finalScore,
          playerName: name,
          contact: contactValue,
        }),
      })
      const data = (await res.json()) as SaveResult & { error?: string }
      if (!res.ok) {
        setFormError(data.error ?? "No se pudo guardar el récord.")
        return
      }
      setResult(data)
      setRefreshKey((value) => value + 1)
    } catch {
      setFormError("No se pudo guardar el récord.")
    } finally {
      setSaving(false)
    }
  }

  const highlight =
    result && typeof result.best === "number"
      ? { name: playerName.trim(), score: result.best }
      : null

  return (
    <div className="relative min-h-svh bg-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,#dbeafe_0%,#ffffff_70%)]" />
      <div className="absolute inset-x-0 top-0 z-40">
        <ColorBar />
      </div>
      <Navbar />
      <main className="relative mx-auto max-w-3xl px-4 pt-28 pb-20 sm:px-6">
        <p className="font-sans text-sm font-medium tracking-widest text-google-red uppercase">
          Navidad
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight md:text-5xl">
          El dinosaurio de Navidad
        </h1>
        <p className="mt-4 max-w-2xl font-sans text-base leading-relaxed text-slate-600 md:text-lg">
          Salta árboles, regalos, chimeneas y renos. Agáchate ante copos, estrellas,
          ángeles y el Grinch. Un solo récord por persona, sin cuenta. El reto cierra
          el 30 de diciembre a las 11:59 p.m.
        </p>
        <section className="mt-6 max-w-2xl rounded-2xl border border-black/8 bg-slate-50 px-4 py-4">
          <h2 className="text-base font-bold tracking-tight">Para participar</h2>
          <ul className="mt-2 space-y-1.5 font-sans text-sm leading-relaxed text-slate-700">
            <li>
              Síguenos en Instagram:{" "}
              <a
                href="https://www.instagram.com/guugul.unam"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-google-blue hover:underline"
              >
                @guugul.unam
              </a>
            </li>
            <li>
              Únete a la comunidad:{" "}
              <Link to="/unete" className="font-medium text-google-blue hover:underline">
                guugul.org/unete
              </Link>
            </li>
          </ul>
        </section>
        <div className="mt-8">
          <DinoGame handleRef={gameRef} closed={closed} onStart={handleStart} onEnd={handleEnd} />
        </div>
        <section className="mt-8" aria-labelledby="premios-navidad">
          <h2 id="premios-navidad" className="text-2xl font-bold tracking-tight">
            Premios
          </h2>
          <p className="mt-2 font-sans text-sm leading-relaxed text-slate-600">
            El lugar se toma de la tabla al cierre del reto, el 30 de diciembre a
            las 11:59 p.m.
          </p>
          <ol className="mt-4 grid gap-2">
            <li className="flex gap-3 rounded-2xl border border-black/8 bg-google-yellow/15 px-4 py-3">
              <span className="w-16 shrink-0 font-sans text-sm font-semibold text-slate-700">
                1.er
              </span>
              <p className="font-sans text-sm leading-relaxed text-slate-800">
                Rompecabezas de Avengers: Doomsday de más de 1000 piezas, plantilla
                completa de stickers de Google Cloud y gorro navideño.
              </p>
            </li>
            <li className="flex gap-3 rounded-2xl border border-black/8 bg-slate-50 px-4 py-3">
              <span className="w-16 shrink-0 font-sans text-sm font-semibold text-slate-700">
                2.º
              </span>
              <p className="font-sans text-sm leading-relaxed text-slate-800">
                Llavero exclusivo de Google Gemini y pin exclusivo de Estudiantes
                Embajadores de Google.
              </p>
            </li>
            <li className="flex gap-3 rounded-2xl border border-black/8 bg-google-green/10 px-4 py-3">
              <span className="w-16 shrink-0 font-sans text-sm font-semibold text-slate-700">
                3.er
              </span>
              <p className="font-sans text-sm leading-relaxed text-slate-800">
                Set de stickers exclusivos de Google Cloud Summit y llavero exclusivo
                de Estudiantes Embajadores de Google.
              </p>
            </li>
            <li className="flex gap-3 rounded-2xl border border-black/8 px-4 py-3">
              <span className="w-16 shrink-0 font-sans text-sm font-semibold text-slate-700">
                4.º–8.º
              </span>
              <p className="font-sans text-sm leading-relaxed text-slate-800">
                Llavero exclusivo de Estudiantes Embajadores de Google.
              </p>
            </li>
          </ol>
        </section>
        <Leaderboard refreshKey={refreshKey} highlight={highlight} />
      </main>
      <Footer />
      {modalOpen ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/45 p-3 sm:items-center">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="navidad-score-title"
            tabIndex={-1}
            className="max-h-[92svh] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-xl outline-none"
          >
            <ColorBar />
            <div className="p-6">
              <h2
                id="navidad-score-title"
                className="font-sans text-sm font-medium tracking-widest text-google-red uppercase"
              >
                Fin de la carrera
              </h2>
              <p className="mt-2 text-5xl font-bold tabular-nums tracking-tight">{finalScore}</p>
              <p className="font-sans text-sm text-slate-500">puntos</p>
              {finalScore < 1 ? (
                <p className="mt-4 font-sans text-sm text-slate-600">
                  Llega al menos a 1 punto para entrar a la tabla.
                </p>
              ) : null}
              {finalScore >= 1 && !result ? (
                <form className="mt-5 space-y-4" onSubmit={(event) => void onSubmit(event)}>
                  <div className="space-y-2">
                    <Label htmlFor="navidad-nombre">Nombre o apodo</Label>
                    <Input
                      id="navidad-nombre"
                      value={playerName}
                      maxLength={20}
                      autoComplete="nickname"
                      className="h-11 text-base"
                      onChange={(event) => setPlayerName(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="navidad-contacto">Instagram o correo</Label>
                    <Input
                      id="navidad-contacto"
                      value={contact}
                      maxLength={80}
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="@tuusuario"
                      className="h-11 text-base"
                      onChange={(event) => setContact(event.target.value)}
                    />
                    <p className="font-sans text-xs leading-relaxed text-slate-500">
                      Solo para contactarte si ganas un premio, no se hará público.
                    </p>
                  </div>
                  {formError ? (
                    <p className="font-sans text-sm text-google-red" role="alert">
                      {formError}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-11 w-full rounded-full bg-google-blue text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {saving ? "Guardando…" : "Guardar récord"}
                  </button>
                </form>
              ) : null}
              {result ? (
                <p className="mt-4 font-sans text-sm leading-relaxed text-slate-700" role="status">
                  {result.improved === false
                    ? `Conservamos tu mejor marca: ${result.best ?? finalScore} puntos.`
                    : typeof result.rank === "number" && result.rank > 0 && result.rank <= 15
                      ? `¡Entraste al top! Vas en el puesto ${result.rank}.`
                      : typeof result.rank === "number" && result.rank > 0
                        ? `Récord guardado. Vas en el puesto ${result.rank}.`
                        : "Récord guardado."}
                </p>
              ) : null}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={playAgain}
                  className="h-11 flex-1 rounded-full bg-slate-900 text-sm font-semibold text-white"
                >
                  Jugar de nuevo
                </button>
                <button
                  type="button"
                  onClick={showTable}
                  className="h-11 flex-1 rounded-full border border-black/10 text-sm font-semibold text-slate-700"
                >
                  Ver tabla
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
