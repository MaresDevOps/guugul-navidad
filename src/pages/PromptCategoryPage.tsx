import { Link, Navigate, useParams } from "react-router-dom"
import { buttonVariants } from "@/components/ui/button"
import { ColorBar } from "@/components/layout/ColorBar"
import { Footer } from "@/components/layout/Footer"
import { Navbar } from "@/components/layout/Navbar"
import { PromptCard } from "@/components/learn/PromptCard"
import { getPromptCategory } from "@/data/prompts"
import { cn } from "@/lib/utils"

export default function PromptCategoryPage() {
  const { slug } = useParams()
  const category = slug ? getPromptCategory(slug) : undefined

  if (!category) {
    return <Navigate to="/aprender/prompts" replace />
  }

  return (
    <div className="relative min-h-svh bg-white">
      <div className="absolute inset-x-0 top-0 z-40">
        <ColorBar />
      </div>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 pt-28 pb-20">
        <div className="flex flex-col items-start gap-6">
          <Link
            to="/aprender/prompts"
            className="font-sans text-sm text-google-blue hover:underline"
          >
            ← Biblioteca de prompts
          </Link>
          <p
            className="rounded-full px-3 py-1 font-sans text-sm font-medium"
            style={{
              backgroundColor: category.color,
              color: category.onColor,
            }}
          >
            {category.tag}
          </p>
        </div>
        <h1 className="mt-5 text-3xl font-bold tracking-tight md:text-5xl">
          {category.title}
        </h1>
        <p className="mt-4 font-sans text-lg leading-relaxed text-slate-600">
          {category.intro}
        </p>
        <p className="mt-2 font-sans text-sm text-slate-500">
          {category.prompts.length}{" "}
          {category.prompts.length === 1 ? "prompt" : "prompts"} en esta
          sección
        </p>

        <div className="mt-8 space-y-4">
          {category.prompts.map((prompt) => (
            <PromptCard
              key={prompt.id}
              prompt={prompt}
              color={category.color}
              onColor={category.onColor}
              surface={category.surface}
            />
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            to="/aprender/prompts"
            className={cn(buttonVariants({ size: "lg" }), "rounded-full px-6")}
          >
            Todas las secciones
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
