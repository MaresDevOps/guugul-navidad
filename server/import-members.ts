import "dotenv/config"
import { readFile } from "node:fs/promises"
import { insertMembersIfNew, type MemberInput } from "./members.js"

function parseCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      quoted = true
    } else if (char === ",") {
      row.push(cell)
      cell = ""
    } else if (char === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else if (char !== "\r") {
      cell += char
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((item) => item.some((value) => value.trim().length > 0))
}

function mexicoTime(value: string) {
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/)
  if (!match) return new Date().toISOString()
  return new Date(`${match[1]}T${match[2]}:00-06:00`).toISOString()
}

function membersFromCsv(text: string): MemberInput[] {
  const [header, ...records] = parseCsv(text)
  if (!header) throw new Error("El CSV no tiene encabezado")
  const index = new Map(header.map((name, position) => [name.trim(), position]))
  const column = (row: string[], name: string) => (row[index.get(name) ?? -1] ?? "").trim()
  return records.map((row) => ({
    name: column(row, "Nombre"),
    email: column(row, "Correo").toLowerCase(),
    phone: column(row, "Teléfono"),
    university: column(row, "Universidad"),
    plantel: column(row, "Plantel"),
    career: column(row, "Carrera"),
    semester: column(row, "Semestre"),
    emailSent: false,
    whatsappSent: false,
    createdAt: mexicoTime(column(row, "Fecha")),
  }))
}

const file = process.argv[2]
if (!file) {
  console.error("Uso: npx tsx server/import-members.ts ruta.csv")
  process.exit(1)
}

const text = await readFile(file, "utf8")
const members = membersFromCsv(text).filter((member) => member.email.includes("@") && member.name)
const result = await insertMembersIfNew(members)
console.log(`Leídos ${members.length}. Nuevos ${result.inserted}. Ya estaban ${result.skipped}.`)
