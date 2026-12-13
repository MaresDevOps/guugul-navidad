# GuugulUNAM — Documentación de implementación

**Sitio en producción:** [https://www.guugul.org](https://www.guugul.org)  
**Repositorio:** [github.com/carrada/GuugulUNAM](https://github.com/carrada/GuugulUNAM)  
**Dominio / marca:** guugul.org · iniciativa estudiantil impulsada por Estudiantes Embajadores Google  
**Documento:** inventario técnico y de producto de lo implementado, con énfasis en lo que más valor aporta al cliente (embajadores, comunidad y coordinación del Programa).

---

## 1. Resumen ejecutivo

GuugulUNAM es una plataforma web completa —no solo una landing— pensada para que un capítulo estudiantil del Programa de Estudiantes Embajadores de Google pueda:

1. **Presentarse** con identidad propia y cumplimiento de marca (sitio independiente, no canal oficial de Google).
2. **Captar miembros** con un flujo de registro que abre de inmediato la comunidad de WhatsApp.
3. **Formar** con talleres, roadmaps, biblioteca de prompts por secciones y certificaciones.
4. **Convocar** a eventos grandes (Cloud Summit, DevFest) con pasos de registro claros.
5. **Ser descubrible** por buscadores y por sistemas de IA (SEO + GEO / `llms.txt`).

El resultado para el cliente es un activo digital mantenible, desplegable en minutos y alineado a los lineamientos del Programa, que convierte iniciativa de embajadores en presencia pública seria y útil para estudiantes.

---

## 2. Stack técnico (lo mejor de la arquitectura)

| Capa | Tecnología | Por qué importa |
|------|------------|-----------------|
| Frontend | React 19 + TypeScript + Vite 8 | SPA rápida, tipado estricto, build moderno |
| Estilos | Tailwind CSS 4 + shadcn/ui (Base UI) | Sistema de diseño consistente, componentes accesibles |
| Rutas | React Router 7 | Rutas profundas por recurso (`/aprender/prompts/:slug`, roadmaps, etc.) |
| Motion / 3D | Motion + GSAP + Three.js (Ballpit en hero) | Primera impresión memorable sin sacrificar el resto del sitio |
| Formularios | Formspree | Altas sin mantener backend de correo en producción |
| Hosting | Vercel (producción en `www.guugul.org`) | CDN global, HTTPS, deploys desde Git |
| Calidad | TypeScript project references + oxlint | Menos regresiones al crecer el contenido |

### Decisiones técnicas destacadas

- **Fuente de verdad de contenido en TypeScript** (`src/data/*`): prompts, roadmaps, talleres, eventos y FAQ viven en datos tipados. Añadir un taller o un prompt no requiere rediseñar páginas.
- **Plugin Vite de SEO prerender** (`vite.config.ts`): en cada `build` se generan `sitemap.xml`, `robots.txt` y un `index.html` por ruta indexable con meta tags correctos. Una SPA “pura” suele fallar en SEO; aquí el HTML de primera carga ya habla el idioma de Google y de crawlers.
- **Capa SEO/GEO centralizada** (`src/seo/`): título, descripción, Open Graph, JSON-LD, keywords y rutas indexables en un solo lugar; el componente `<Seo />` actualiza el documento al navegar.
- **Rewrites SPA en Vercel** con excepción explícita para `api/`, `robots.txt`, `sitemap.xml`, `llms.txt`, etc.: deep links y archivos de descubrimiento no se pisan entre sí.
- **Headers de seguridad básicos** (`X-Content-Type-Options`, `Referrer-Policy`, DNS prefetch): higiene de producción sin fricción.
- **Identidad tipográfica propia**: Plus Jakarta Sans self-hosted (OFL), sin tipografías institucionales de Google.
- **Paleta propia** distinta de los hex oficiales de Google (`#4285F4` / `#DB4437` / `#F4B400` / `#0F9D58` → `#2563EB` / `#FF3131` / `#FABD09` / `#00AB4B`).

**Valor para el cliente:** menos dependencia de agencia para cada cambio de contenido; el embajador (o Chiikö) edita datos tipados, hace deploy y el SEO/sitemap se regeneran solos. Cumplimiento de marca queda “baked in” al diseño, no como un disclaimer suelto.

---

## 3. Mapa de producto (qué tiene el sitio hoy)

### 3.1 Inicio (`/`)

- Hero con wordmark **Guugul**, lema de comunidad impulsada por embajadores y escena 3D (Ballpit) con scroll móvil corregido.
- Secciones About, Features y Community: narrativa de brecha aula–industria y CTA a unirse / aprender.
- Color bar de acentos de la marca propia en la parte superior (identidad visual recurrente).

**Valor:** primera impresión de producto serio, no de “página de enlace en bio”. Ayuda a que la coordinación y la comunidad perciban profesionalismo.

### 3.2 Únete (`/unete`)

- Formulario completo: nombre, correo, teléfono, universidad (con sugerencias), plantel, carrera, semestre (incluye Egresadx / Docente).
- Consentimiento explícito para WhatsApp.
- Envío vía **Formspree**; al completar, apertura de la **invitación al canal de Anuncios** en WhatsApp.
- Validación de campos y estados de error/éxito claros.

**Valor:** convierte interés en membresía real en un solo flujo. El cliente no pierde leads en un “escríbenos” ambiguo; el embajador recibe registros y el estudiante cae en el canal operativo.

### 3.3 Eventos (`/eventos`)

- Página dedicada (separada de talleres) para hitos como **Google Cloud Summit 2026** y **DevFest CDMX**.
- Pasos de registro / RSVP documentados donde aplica.

**Valor:** reduce fricción de inscripción a eventos grandes; Guugul actúa como amplificador local sin pretender ser el organizador oficial cuando no lo es.

### 3.4 Aprender (`/aprender`) — hub de formación

Cuatro vías principales:

| Vía | Ruta | Qué entrega |
|-----|------|-------------|
| Talleres | `/aprender/talleres` | Próximos y pasados (p. ej. GDG CDMX, Careers on Air / SWE+) |
| Roadmaps | `/aprender/roadmaps` → `/:slug` | Secuencias de estudio con Gemini (práctica, memorización, demostración formal) |
| Biblioteca de prompts | `/aprender/prompts` → `/:slug` | Hub por secciones + detalle con copia de prompts |
| Certificaciones | `/aprender/certificaciones` | Rutas hacia cursos oficiales de Google en Coursera |

**Valor:** Guugul deja de ser solo “comunidad de avisos” y se convierte en **centro de recursos reutilizables**. Eso es exactamente el tipo de iniciativa que el Programa celebra (cocreación, valor para todos los embajadores y estudiantes).

### 3.5 Biblioteca de prompts (funcionalidad estrella de contenido)

**Antes:** una cola vertical interminable de fichas.  
**Ahora:**

1. Hub en `/aprender/prompts` con **recuadros por sección** (color, ícono, conteo de prompts, CTA “Ver sección”).
2. Detalle en `/aprender/prompts/:slug` solo con los prompts de esa categoría.
3. Cada ficha: cuándo / dónde usarlo + texto del prompt + **botón Copiar**.

Secciones implementadas:

- Dominio académico y Study Notebooks  
- Desarrollo de software y arquitectura  
- Diseño UI/UX y generación creativa  
- Videos en Gemini Omni  
- Bienestar y carga mental en la universidad (con límites claros: no terapia / no emergencia)  
- Empleabilidad y desarrollo profesional  

**Valor:** usabilidad real. Un estudiante encuentra “Omni” o “ansiedad pre-examen” en dos clics; no abandona por fatiga de scroll. Para el cliente, es el artefacto más fácil de mostrar a coordinación y a otros capítulos como prueba de impacto.

### 3.6 Roadmaps técnicos

Tres rutas profundas con módulos, objetivos y prompts en secuencia (Gemini como entrenador / examinador / jurado, según la ruta). UI alineada a la misma identidad (franja de color + detalle).

**Valor:** material pedagógico estructurado, no posts sueltos. Escala mejor a mentorías y réplica en otras universidades.

### 3.7 FAQ, aviso legal y términos

- FAQ transparente (quién puede entrar, qué sí / qué no promete la comunidad).
- Aviso legal y términos con dominio **guugul.org**, tono de iniciativa independiente.
- Footer con disclaimer: *«Sitio independiente. No constituye un canal oficial de Google.»*

**Valor:** reduce riesgo reputacional y de confusión de marca frente a Google / Amplifica; protege al embajador y al proyecto.

---

## 4. SEO, GEO y descubrimiento (ventaja competitiva técnica)

Implementado de punta a punta:

| Activo | Función |
|--------|---------|
| Meta por ruta (`src/seo/pages.ts`) | Title / description / prioridad / changefreq |
| Open Graph + Twitter cards | Previews correctos en WhatsApp, LinkedIn, X |
| JSON-LD (`schema.ts`) | Organization, WebSite, rutas de aprendizaje / recursos |
| GEO (lat/long, región MX-CMX, dirección CU) | Señales locales para contexto México / CDMX |
| `sitemap.xml` generado en build | Indexación de todas las rutas públicas |
| `robots.txt` | Reglas de crawling coherentes |
| `llms.txt` + `llms-full.txt` | Resumen legible por agentes de IA |
| `humans.txt` | Créditos / metaficha humana |
| PWA light (`manifest.webmanifest` + iconos) | Mejor “añadir a inicio” y branding en móvil |
| Favicons propios | Identidad Guugul, no marca Google |

El prerender por ruta hace que crawlers que no ejecutan JS bien igual vean título y descripción correctos en la primera respuesta HTML.

**Valor para el cliente:** más probabilidad de aparecer en búsquedas (“prompts Gemini estudiantes”, “GuugulUNAM”, eventos) y de que ChatGPT / Perplexity / similares citen el sitio con hechos correctos (independiente, embajadores, no Google oficial). Eso multiplica alcance sin pauta paga.

---

## 5. Cumplimiento de imagen institucional

Tras observaciones de coordinación (WhatsApp) y alineación con las Directrices 2026 y el Término de Autorización:

- Tipografía propia (Plus Jakarta Sans), no Product/Google Sans.
- Paleta hexadecimal propia, no la oficial de Google.
- Favicon / iconos propios.
- Disclaimer de sitio independiente en pie.
- Lema que reconoce impulso de embajadores sin presentarse como propiedad de Google.
- Informe LaTeX de adecuación en `docs/informes/` (trazabilidad frente a coordinación).

**Valor:** el proyecto puede seguir creciendo (prompts, eventos, talleres) **sin chocar** con lineamientos de marca; reduce retrabajo y fricción con el Programa.

---

## 6. Operación y despliegue

- **GitHub** como fuente de verdad del código.
- **Vercel** (`aws-sbgunam` / proyecto `guugul-unam`) → alias de producción `www.guugul.org`.
- Build: `tsc -b && vite build` (falla el deploy si hay errores de tipos).
- Contenido nuevo = editar `src/data` + commit + deploy; sitemap/SEO se actualizan en el mismo pipeline.

**Valor:** ciclo corto de publicación. Ideal para embajadores que anuncian talleres con poco margen de tiempo.

---

## 7. Funcionalidades que más destacan (y por qué ayudan)

Ordenadas por impacto percibido para el cliente:

1. **Biblioteca de prompts por secciones + copiar**  
   Producto tangible, compartible y medible (“mira lo que construimos”). Acelera adopción de Gemini en la comunidad.

2. **Hub Aprender (talleres / roadmaps / prompts / certificaciones)**  
   Posiciona a Guugul como plataforma educativa, no solo grupo de WhatsApp.

3. **Flujo Únete → Formspree → WhatsApp**  
   Cierra el embudo: visitante → registro → comunidad activa.

4. **SEO prerender + llms.txt / GEO**  
   Visibilidad orgánica y citabilidad por IA; activo a largo plazo.

5. **Eventos y talleres con estructura (próximos/pasados, pasos de registro)**  
   Claridad operativa para convocatorias reales (Summit, DevFest, GDG).

6. **Identidad propia + disclaimer**  
   Permite crecer sin conflicto de marca; profesionaliza la iniciativa ante coordinación.

7. **Hero 3D / motion con identidad de marca**  
   Diferenciación visual frente a landings genéricas de comunidades estudiantiles.

8. **Datos tipados y componentes reutilizables**  
   Coste marginal bajo de añadir contenido; mantenimiento viable para el equipo.

---

## 8. Inventario de rutas públicas relevantes

| Ruta | Rol |
|------|-----|
| `/` | Landing |
| `/unete` | Captación |
| `/eventos` | Convocatorias grandes |
| `/aprender` | Hub de formación |
| `/aprender/talleres` | Talleres |
| `/aprender/roadmaps` | Índice de roadmaps |
| `/aprender/roadmaps/:slug` | Roadmap detallado |
| `/aprender/prompts` | Índice de secciones de prompts |
| `/aprender/prompts/:slug` | Prompts de una sección |
| `/aprender/certificaciones` | Certificaciones Google |
| `/faq` | Preguntas frecuentes |
| `/aviso-legal` | Aviso legal |
| `/terminos-y-condiciones` | Términos |

---

## 9. Qué gana el cliente (cierre)

| Necesidad del cliente | Cómo lo cubre el sitio |
|----------------------|-------------------------|
| Demostrar iniciativa ante el Programa | Artefactos públicos (prompts, roadmaps, eventos) enlazables |
| Cumplir lineamientos de marca Google | Identidad propia + disclaimer + tipografía/paleta no oficiales |
| Crecer la comunidad | Registro + WhatsApp en un flujo |
| Formar sin depender solo de lives | Contenido evergreen (prompts/roadmaps) |
| Ser encontrable | SEO prerender, sitemap, OG, llms.txt |
| Mantener barato y rápido | Vite + Vercel + datos en TS |
| Escalar a más capítulos / embajadores | Estructura replicable (secciones, tracks, cards) |

En una frase: **Guugul.org convierte el rol de Embajador en un producto digital claro** —con marca propia, captación, formación y descubrimiento— que aporta valor medible a estudiantes y credibilidad frente a la coordinación del Programa.

---

## 10. Referencias internas del repo

- Contenido: `src/data/` (`prompts.ts`, `roadmaps.ts`, `learn.ts`, `events.ts`, `faqs.ts`, `schools.ts`)
- SEO: `src/seo/`, plugin en `vite.config.ts`, archivos en `public/llms*.txt`
- UI clave: `src/pages/`, `src/components/learn/`, `src/components/join/`, `src/components/sections/`
- Deploy: `vercel.json`
- Cumplimiento de marca: `docs/informes/informe-adecuacion-marca-guugul.pdf`

---

*Documento generado a partir del estado del código y de las funcionalidades en producción / en árbol de trabajo de GuugulUNAM.*
