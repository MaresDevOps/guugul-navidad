import { clientIp, startNavidad } from "../../server/navidad.js"

type VercelRequest = {
  method?: string
  headers: Record<string, string | string[] | undefined>
}

type VercelResponse = {
  status: (code: number) => VercelResponse
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store")
  if (req.method !== "POST") {
    res.status(405).json({ error: "Método no permitido." })
    return
  }
  const result = await startNavidad(clientIp(req.headers))
  res.status(result.status).json(result.json)
}
