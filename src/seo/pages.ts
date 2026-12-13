import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  SITE_NAME,
  normalizePath,
} from "./site.ts"

export type PageSeo = {
  path: string
  title: string
  description: string
  keywords?: string
  robots?: string
  ogType?: "website" | "article"
  changefreq: "weekly" | "monthly" | "yearly"
  priority: number
}

export const PAGES: PageSeo[] = [
  {
    path: "/",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    keywords:
      "GuugulUNAM, Google Ambassadors, comunidad estudiantil UNAM, Facultad de Ciencias, Google México, estudiantes México",
    changefreq: "weekly",
    priority: 1,
  },
  {
    path: "/unete",
    title: `Únete a GuugulUNAM · Canal de avisos para estudiantes`,
    description:
      "Regístrate en GuugulUNAM y entra al canal de Anuncios en WhatsApp: eventos en oficinas de Google, herramientas nuevas y acceso anticipado. Abierto a cualquier universidad de México.",
    keywords:
      "unirse GuugulUNAM, comunidad Google estudiantes, WhatsApp avisos Google, registro estudiantes México",
    changefreq: "monthly",
    priority: 0.9,
  },
  {
    path: "/eventos",
    title: `Eventos · Google Cloud Summit y DevFest CDMX · ${SITE_NAME}`,
    description:
      "Convocatorias para la comunidad: Google Cloud Summit 2026 en Expo Santa Fe y DevFest 2026 en Ciudad de México. Fechas, sedes y cómo registrarte.",
    keywords:
      "Google Cloud Summit 2026 CDMX, DevFest 2026 Ciudad de México, eventos Google estudiantes, Expo Santa Fe",
    changefreq: "weekly",
    priority: 0.9,
  },
  {
    path: "/aprender",
    title: `Aprender · Talleres, roadmaps, prompts y certificaciones · ${SITE_NAME}`,
    description:
      "Formación de GuugulUNAM: talleres prácticos, roadmaps técnicos con Gemini, biblioteca de prompts y certificaciones oficiales de Google en Coursera.",
    changefreq: "weekly",
    priority: 0.9,
  },
  {
    path: "/aprender/prompts",
    title: `Biblioteca de prompts para Gemini · Aprender · ${SITE_NAME}`,
    description:
      "Mega-prompts para Google Gemini, Study Notebooks y Gemini Omni: estudio, código, diseño, video, bienestar académico y empleabilidad. Elige una sección y copia el que necesites.",
    changefreq: "monthly",
    priority: 0.8,
  },
  {
    path: "/aprender/prompts/dominio-academico",
    title: `Prompts de dominio académico y Study Notebooks · ${SITE_NAME}`,
    description:
      "Tutor socrático, simulador de exámenes, matriz de literatura y método Feynman para estudiar con Gemini y Study Notebooks.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/prompts/desarrollo-software",
    title: `Prompts de desarrollo de software y arquitectura · ${SITE_NAME}`,
    description:
      "Arquitectura senior, code review implacable y debugging causal para proyectos full-stack con Gemini.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/prompts/diseno-ui-ux",
    title: `Prompts de diseño UI/UX y generación creativa · ${SITE_NAME}`,
    description:
      "Ingeniería inversa visual, diagramas táctiles y auditoría de accesibilidad con Gemini.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/prompts/gemini-omni",
    title: `Prompts para videos en Gemini Omni · ${SITE_NAME}`,
    description:
      "Briefs de dirección, plano secuencia, imagen a video y edición conversacional para Gemini Omni.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/prompts/bienestar",
    title: `Prompts de bienestar y carga mental universitaria · ${SITE_NAME}`,
    description:
      "Vaciado de cabeza, triage semanal, ansiedad pre-examen y límites digitales. No sustituyen terapia.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/prompts/empleabilidad",
    title: `Prompts de empleabilidad y desarrollo profesional · ${SITE_NAME}`,
    description:
      "Optimizador de CV ATS, simulador de entrevista técnica y desglose de producto en sprints con Gemini.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/roadmaps",
    title: `Roadmaps técnicos con Gemini · Aprender · ${SITE_NAME}`,
    description:
      "Tres secuencias para estudiar con Gemini: práctica de ejercicios, memorización activa y demostración formal. Pensados para estudiantes universitarios.",
    changefreq: "monthly",
    priority: 0.8,
  },
  {
    path: "/aprender/roadmaps/examen-por-practica",
    title: `Estudiar para un examen con práctica de ejercicios · ${SITE_NAME}`,
    description:
      "Roadmap de 7 módulos para exámenes que se ganan resolviendo: cálculo, álgebra, probabilidad, física o estructuras de datos. Gemini actúa como entrenador.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/roadmaps/memorizar-conceptos",
    title: `Memorizar conceptos con recuperación activa · ${SITE_NAME}`,
    description:
      "Roadmap para retener definiciones, teoremas y protocolos con recuperación activa y repetición espaciada. Gemini te examina; tú contestas sin mirar apuntes.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/roadmaps/demostracion-formal",
    title: `Demostrar matemáticas de forma formal · ${SITE_NAME}`,
    description:
      "Roadmap de rigor matemático: cuantificadores, inducción y escritura de demostraciones. Gemini actúa como jurado y no demuestra por ti.",
    ogType: "article",
    changefreq: "monthly",
    priority: 0.7,
  },
  {
    path: "/aprender/talleres",
    title: `Talleres prácticos · Aprender · ${SITE_NAME}`,
    description:
      "Sesiones hands-on de software, datos e IA. Incluye encuentros compartidos de Google Developers Group CDMX, como el club de lectura de papers de AI.",
    changefreq: "weekly",
    priority: 0.8,
  },
  {
    path: "/aprender/certificaciones",
    title: `Certificaciones y cursos oficiales de Google · ${SITE_NAME}`,
    description:
      "Guía de Certificados Profesionales y cursos cortos de Crece con Google en Coursera: datos, ciberseguridad, UX, cloud, IA y más. Guugul orienta; Google certifica.",
    changefreq: "monthly",
    priority: 0.8,
  },
  {
    path: "/faq",
    title: `Preguntas frecuentes · ¿Quién puede unirse a GuugulUNAM?`,
    description:
      "GuugulUNAM no es exclusivo de la UNAM. Respuestas sobre el canal de Anuncios, eventos en oficinas de Google, acceso anticipado a herramientas y el registro.",
    keywords:
      "FAQ GuugulUNAM, comunidad abierta universidades México, Google Ambassadors UNAM, WhatsApp anuncios estudiantes",
    changefreq: "monthly",
    priority: 0.8,
  },
  {
    path: "/navidad",
    title: `Dinosaurio de Navidad · ${SITE_NAME}`,
    description:
      "Minijuego navideño de GuugulUNAM. El reto cierra el 30 de diciembre a las 11:59 p.m. Corre con el dinosaurio de Santa y compite por los premios del reto.",
    keywords:
      "juego navidad GuugulUNAM, dinosaurio navideño, leaderboard estudiantes",
    changefreq: "weekly",
    priority: 0.6,
  },
  {
    path: "/aviso-legal",
    title: `Aviso legal · ${SITE_NAME}`,
    description:
      "Naturaleza independiente de GuugulUNAM, uso de marcas, datos personales y relación con Google LLC y la UNAM. Iniciativa estudiantil de la Facultad de Ciencias.",
    changefreq: "yearly",
    priority: 0.3,
  },
  {
    path: "/terminos-y-condiciones",
    title: `Términos y condiciones · ${SITE_NAME}`,
    description:
      "Condiciones de uso del sitio guugul.org y de la participación en GuugulUNAM: registro, canal de avisos, conducta y límites de la comunidad estudiantil.",
    changefreq: "yearly",
    priority: 0.3,
  },
]

const PAGE_BY_PATH = new Map(PAGES.map((page) => [page.path, page]))

export function getPageSeo(pathname: string): PageSeo {
  const path = normalizePath(pathname)
  const exact = PAGE_BY_PATH.get(path)
  if (exact) return exact

  return {
    path,
    title: `${SITE_NAME} — Comunidad estudiantil Google Ambassadors`,
    description: DEFAULT_DESCRIPTION,
    robots: "index, follow",
    changefreq: "monthly",
    priority: 0.5,
  }
}

export const INDEXABLE_PATHS = PAGES.map((page) => page.path)
