import { clientIp, submitNavidad } from "../../server/navidad.js"

type VercelRequest = {
  method?: string
  body: unknown
  headers: Record<string, string | string[] | undefined>
}

type VercelResponse = {
  status: (code: number) => VercelResponse
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

function readJson(body: unknown) {
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as unknown
    } catch {
      return null
    }
  }
  return body
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store")
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido." })
    return
  }
  const result = await submitNavidad(readJson(req.body), clientIp(req.headers))
  res.status(result.status).json(result.json)
}
