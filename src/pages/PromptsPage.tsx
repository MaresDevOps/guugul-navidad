import { Link } from "react-router-dom"
import {
  BookOpen,
  Briefcase,
  Code2,
  GraduationCap,
  HeartPulse,
  Palette,
  Video,
  type LucideIcon,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { ColorBar } from "@/components/layout/ColorBar"
import { Footer } from "@/components/layout/Footer"
import { Navbar } from "@/components/layout/Navbar"
import { PROMPT_CATEGORIES } from "@/data/prompts"
import { cn } from "@/lib/utils"

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "dominio-academico": GraduationCap,
  "desarrollo-software": Code2,
  "diseno-ui-ux": Palette,
  "gemini-omni": Video,
  bienestar: HeartPulse,
  empleabilidad: Briefcase,
}

export default function PromptsPage() {
  return (
    <div className="relative min-h-svh bg-white">
      <div className="absolute inset-x-0 top-0 z-40">
        <ColorBar />
      </div>
      <Navbar />
      <main className="mx-auto max-w-4xl px-6 pt-28 pb-20">
        <div className="flex flex-col items-start gap-8">
          <Link
            to="/aprender"
            className="font-sans text-sm text-google-blue hover:underline"
          >
            ← Aprender
          </Link>
          <div className="flex size-12 items-center justify-center rounded-xl bg-[#dbeafe] text-[#2563eb]">
            <BookOpen className="size-6" aria-hidden="true" />
          </div>
        </div>
        <h1 className="mt-5 text-3xl font-bold tracking-tight md:text-5xl">
          Biblioteca de prompts
        </h1>
        <p className="mt-4 max-w-2xl font-sans text-lg leading-relaxed text-slate-600">
          Elige una sección. Dentro encontrarás mega-prompts listos para
          copiar y adaptar en Google Gemini, Study Notebooks o Gemini Omni.
        </p>

        <aside className="mt-8 max-w-2xl rounded-2xl bg-[#dbeafe] p-5 font-sans text-sm leading-relaxed text-slate-800">
          <p className="font-heading text-base font-bold text-slate-900">
            Cómo usarlos
          </p>
          <ul className="mt-3 space-y-2">
            <li>
              Entra a la sección que necesitas, abre la ficha, sustituye los
              corchetes y pega el prompt en Gemini (o Omni si es de video).
            </li>
            <li>
              Revisa siempre el resultado. Los de bienestar organizan carga;
              <span className="font-medium"> no sustituyen terapia</span> ni
              atención de emergencia.
            </li>
          </ul>
        </aside>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {PROMPT_CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICONS[category.slug] ?? BookOpen
            const count = category.prompts.length
            return (
              <Link
                key={category.slug}
                to={`/aprender/prompts/${category.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl transition-transform duration-200 hover:-translate-y-0.5"
                style={{ backgroundColor: category.surface }}
              >
                <div
                  className="flex items-center justify-between gap-3 px-5 py-3"
                  style={{
                    backgroundColor: category.color,
                    color: category.onColor,
                  }}
                >
                  <span className="font-sans text-sm font-medium tracking-wide">
                    {category.tag}
                  </span>
                  <Icon className="size-5 shrink-0 opacity-90" aria-hidden />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-heading text-xl font-bold tracking-tight text-slate-900">
                    {category.title}
                  </h2>
                  <p className="mt-2 flex-1 font-sans text-sm leading-relaxed text-slate-700">
                    {category.intro}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="font-sans text-xs font-medium text-slate-500">
                      {count} {count === 1 ? "prompt" : "prompts"}
                    </span>
                    <span className="font-sans text-sm font-medium text-slate-900 transition-opacity group-hover:opacity-80">
                      Ver sección →
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>

        <p className="mt-10 max-w-2xl font-sans text-base leading-relaxed text-slate-600">
          La biblioteca se irá ampliando. Si un prompt te sirve en clase o en
          un proyecto, tráelo a mentoría y cuéntanos cómo lo adaptaste.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            to="/unete"
            className={cn(buttonVariants({ size: "lg" }), "rounded-full px-6")}
          >
            Únete a la comunidad
          </Link>
          <Link
            to="/aprender"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "rounded-full bg-white px-6",
            )}
          >
            Volver a Aprender
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  )
}
