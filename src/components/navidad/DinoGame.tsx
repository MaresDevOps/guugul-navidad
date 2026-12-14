import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import {
  NavidadGame,
  VIEW_H,
  VIEW_W,
  type GameStatus,
  type RunResult,
} from "@/game/navidad/engine"
import { loadChristmasArt } from "@/game/navidad/sprites"
import { NAVIDAD_BEST_KEY, readBest, writeLocal } from "@/game/navidad/storage"

export type DinoGameHandle = {
  restart: () => void
  setSeed: (runSeq: number, seed: number) => void
  failSeed: (runSeq: number) => void
}

export function DinoGame({
  handleRef,
  closed = false,
  onStart,
  onEnd,
}: {
  handleRef: { current: DinoGameHandle | null }
  closed?: boolean
  onStart: (runSeq: number) => void
  onEnd: (result: RunResult) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<NavidadGame | null>(null)
  const onStartRef = useRef(onStart)
  const onEndRef = useRef(onEnd)
  const closedRef = useRef(closed)
  const [status, setStatus] = useState<GameStatus>("ready")
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(readBest)
  const [milestone, setMilestone] = useState(0)
  const [flashScore, setFlashScore] = useState(false)

  useEffect(() => {
    onStartRef.current = onStart
  }, [onStart])

  useEffect(() => {
    onEndRef.current = onEnd
  }, [onEnd])

  useEffect(() => {
    closedRef.current = closed
    if (closed) gameRef.current?.setLocked(true)
  }, [closed])

  useEffect(() => {
    if (milestone === 0) return
    setFlashScore(true)
    const timer = window.setTimeout(() => setFlashScore(false), 1500)
    return () => window.clearTimeout(timer)
  }, [milestone])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let game: NavidadGame | null = null
    let cancel = false
    loadChristmasArt()
      .then(() => {
        if (cancel) return
        game = new NavidadGame(canvas, {
          onStart: (runSeq) => onStartRef.current(runSeq),
          onEnd: (run) => {
            setBest((prev) => {
              const next = Math.max(prev, run.score)
              if (next > prev) writeLocal(NAVIDAD_BEST_KEY, String(next))
              return next
            })
            onEndRef.current(run)
          },
          onScore: (value) => {
            setScore((prev) => (prev === value ? prev : value))
            if (value > 0 && value % 100 === 0) setMilestone(value)
          },
          onStatus: (value) => setStatus((prev) => (prev === value ? prev : value)),
        })
        if (closedRef.current) game.setLocked(true)
        gameRef.current = game
        handleRef.current = {
          restart: () => game?.restart(),
          setSeed: (runSeq, seed) => game?.setSeed(runSeq, seed),
          failSeed: (runSeq) => game?.failSeed(runSeq),
        }
      })
    return () => {
      cancel = true
      game?.destroy()
      gameRef.current = null
      handleRef.current = null
    }
  }, [handleRef])

  useEffect(() => {
    function typing(target: EventTarget | null) {
      return target instanceof HTMLElement && Boolean(target.closest("input, textarea, select"))
    }
    function onKeyDown(event: KeyboardEvent) {
      if (!event.isTrusted) return
      const game = gameRef.current
      if (!game || closedRef.current || typing(event.target) || !game.acceptsInput()) return
      if (event.code === "ArrowDown") {
        event.preventDefault()
        game.setDuckKey(true)
      }
      if (event.code === "Space" || event.code === "ArrowUp") {
        event.preventDefault()
        if (event.repeat) return
        game.jump()
      }
    }
    function onKeyUp(event: KeyboardEvent) {
      if (!event.isTrusted) return
      if (event.code === "ArrowDown") gameRef.current?.setDuckKey(false)
      if (event.code === "Space" || event.code === "ArrowUp") gameRef.current?.releaseJump()
    }
    function onBlur() {
      gameRef.current?.setDuckKey(false)
      gameRef.current?.setDuckPointer(false)
      gameRef.current?.releaseJump()
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", onBlur)
    }
  }, [])

  function pressJump(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!event.nativeEvent.isTrusted) return
    event.preventDefault()
    if (closedRef.current) return
    if (status === "dead") {
      gameRef.current?.restart()
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    gameRef.current?.jump()
  }

  function releaseJump(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    gameRef.current?.releaseJump()
  }

  function pressDuck(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!event.nativeEvent.isTrusted) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    gameRef.current?.setDuckButton(true)
  }

  function releaseDuck(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    gameRef.current?.setDuckButton(false)
  }

  function onCanvasDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!event.nativeEvent.isTrusted) return
    if (closedRef.current) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const localY = event.clientY - rect.top
    event.currentTarget.setPointerCapture(event.pointerId)
    if (status === "dead") return
    if (localY > rect.height * 0.72) {
      gameRef.current?.setDuckPointer(true)
      return
    }
    gameRef.current?.jump()
    event.currentTarget.dataset.swipe = String(event.clientY)
  }

  function onCanvasMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === "mouse" && event.buttons === 0) return
    const raw = event.currentTarget.dataset.swipe
    if (!raw) return
    const origin = Number(raw)
    if (!Number.isFinite(origin)) return
    if (event.clientY - origin > 28) {
      gameRef.current?.setDuckPointer(true)
      delete event.currentTarget.dataset.swipe
    }
  }

  function onCanvasUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    delete event.currentTarget.dataset.swipe
    gameRef.current?.setDuckPointer(false)
    gameRef.current?.releaseJump()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-black/8 bg-[#e8f2ff] shadow-sm">
      <div className="flex items-end justify-between gap-3 px-4 pt-3 pb-2">
        <p className="font-sans text-sm text-slate-500">
          Mejor{" "}
          <span className="font-semibold text-slate-800 tabular-nums">{best}</span>
        </p>
        <p
          className={`text-3xl font-bold tabular-nums tracking-tight text-slate-900 ${flashScore ? "animate-navidad-score" : ""}`}
          aria-live="polite"
        >
          {score}
        </p>
      </div>
      <div className="relative mx-3 overflow-hidden rounded-2xl bg-[#d7e7ff]">
        <canvas
          ref={canvasRef}
          width={VIEW_W}
          height={VIEW_H}
          role="application"
          aria-label="Dinosaurio de Navidad. Espacio para saltar, flecha abajo para agacharse."
          className="block h-auto w-full touch-none select-none [image-rendering:pixelated]"
          style={{ imageRendering: "pixelated", aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
          onPointerDown={onCanvasDown}
          onPointerMove={onCanvasMove}
          onPointerUp={onCanvasUp}
          onPointerCancel={onCanvasUp}
          onPointerLeave={onCanvasUp}
          onContextMenu={(event) => event.preventDefault()}
        />
        {closed ? (
          <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
            <span className="rounded-full bg-white/85 px-3 py-1 font-sans text-sm font-medium text-slate-700 shadow-sm">
              El reto cerró el 30 de diciembre a las 11:59 p.m.
            </span>
          </p>
        ) : status === "ready" ? (
          <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
            <span className="rounded-full bg-white/85 px-3 py-1 font-sans text-sm font-medium text-slate-700 shadow-sm">
              Toca o pulsa espacio para empezar
            </span>
          </p>
        ) : null}
      </div>
      <div className={`grid gap-2 p-3 ${status === "dead" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"}`}>
        <button
          type="button"
          className={`rounded-2xl bg-google-blue font-semibold text-white touch-none select-none active:brightness-110 disabled:opacity-50 ${status === "dead" ? "h-16 text-lg sm:h-14 sm:text-base" : "h-14 text-base"}`}
          disabled={closed}
          onPointerDown={pressJump}
          onPointerUp={releaseJump}
          onPointerCancel={releaseJump}
        >
          {status === "dead" ? "Jugar de nuevo" : "Saltar"}
        </button>
        <button
          type="button"
          className={`h-14 rounded-2xl border-2 border-google-red bg-white text-base font-semibold text-google-red touch-none select-none active:bg-red-50 disabled:opacity-50 ${status === "dead" ? "hidden sm:block" : ""}`}
          disabled={closed}
          onPointerDown={pressDuck}
          onPointerUp={releaseDuck}
          onPointerCancel={releaseDuck}
        >
          Agacharse
        </button>
      </div>
      <p className="px-4 pb-4 font-sans text-sm leading-relaxed text-slate-600">
        <kbd className="rounded-md border border-black/10 bg-white px-1.5 py-0.5 text-xs whitespace-nowrap">
          Espacio
        </kbd>{" "}
        o la parte alta de la pantalla para saltar. Mantén para llegar más alto y suelta para un salto corto.{" "}
        <kbd className="rounded-md border border-black/10 bg-white px-1.5 py-0.5 text-xs whitespace-nowrap">
          Abajo
        </kbd>
        , el botón o deslizar hacia abajo para agacharte. El puntaje sube 10 puntos por segundo.
      </p>
    </section>
  )
}
