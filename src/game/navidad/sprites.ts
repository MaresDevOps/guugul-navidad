import { asset } from "@/lib/asset"
import { DINO_GEOM, HAZARD_GEOM, type Geometry, type HazardId } from "../../../server/navidad-sim.ts"

export type Sprite = {
  w: number
  h: number
  /** Dibujo listo: el dinosaurio o un icono de Icons8. */
  bitmap?: CanvasImageSource
}

export type Box = { x: number; y: number; w: number; h: number }

export type Frame = { sprite: Sprite; box: Box }

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
) {
  if (!sprite.bitmap) return
  ctx.drawImage(sprite.bitmap, Math.round(x), Math.round(y))
}

const RUN_W = DINO_GEOM.run.w
const RUN_H = DINO_GEOM.run.h
const DUCK_W = DINO_GEOM.duck.w
const DUCK_H = DINO_GEOM.duck.h

function frameFromGeometry(geom: Geometry): Frame {
  return {
    sprite: { w: geom.w, h: geom.h },
    box: { ...geom.box },
  }
}

/** El personaje sale de public/dinogame.svg, reducido al tamaño del juego. */
export const DINO = {
  run: [frameFromGeometry(DINO_GEOM.run), frameFromGeometry(DINO_GEOM.run)] as const,
  jump: frameFromGeometry(DINO_GEOM.jump),
  duck: [frameFromGeometry(DINO_GEOM.duck), frameFromGeometry(DINO_GEOM.duck)] as const,
  dead: frameFromGeometry(DINO_GEOM.run),
  blink: frameFromGeometry(DINO_GEOM.run),
}

const BODY: [number, number, number, number] = [40, 40, 40, 255]
const HAT: [number, number, number, number] = [255, 49, 49, 255]
const BRIM: [number, number, number, number] = [255, 255, 255, 255]
const EYE: [number, number, number, number] = [16, 16, 16, 255]

function rasterDino(image: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
  const source = document.createElement("canvas")
  source.width = image.naturalWidth
  source.height = image.naturalHeight
  const sourceCtx = source.getContext("2d", { willReadFrequently: true })
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  if (!sourceCtx) return canvas
  sourceCtx.drawImage(image, 0, 0)
  const pixels = sourceCtx.getImageData(0, 0, source.width, source.height).data
  let minX = source.width
  let minY = source.height
  let maxX = -1
  let maxY = -1
  const opaqueAt = (x: number, y: number) => (pixels[(y * source.width + x) * 4 + 3] ?? 0) > 40
  for (let y = 0; y < source.height; y += 2) {
    for (let x = 0; x < source.width; x += 2) {
      if (!opaqueAt(x, y)) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  const cropW = Math.max(1, maxX - minX + 1)
  const cropH = Math.max(1, maxY - minY + 1)
  const mask = new Uint8Array(width * height)
  for (let ty = 0; ty < height; ty++) {
    const y0 = minY + Math.floor((ty * cropH) / height)
    const y1 = Math.max(y0 + 1, minY + Math.floor(((ty + 1) * cropH) / height))
    for (let tx = 0; tx < width; tx++) {
      const x0 = minX + Math.floor((tx * cropW) / width)
      const x1 = Math.max(x0 + 1, minX + Math.floor(((tx + 1) * cropW) / width))
      let filled = 0
      let total = 0
      const stepY = Math.max(1, Math.floor((y1 - y0) / 4))
      const stepX = Math.max(1, Math.floor((x1 - x0) / 4))
      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          total++
          if (opaqueAt(x, y)) filled++
        }
      }
      if (filled * 2 > total) mask[ty * width + tx] = 1
    }
  }

  const label = new Int16Array(width * height)
  const sizes: number[] = [0]
  const bounds: { minX: number; minY: number; maxX: number; maxY: number }[] = [
    { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  ]
  let next = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x
      if (!mask[start] || label[start]) continue
      next++
      const queue = [start]
      label[start] = next
      let count = 0
      let boxMinX = x
      let boxMinY = y
      let boxMaxX = x
      let boxMaxY = y
      while (queue.length > 0) {
        const index = queue.pop() ?? 0
        count++
        const cx = index % width
        const cy = (index - cx) / width
        if (cx < boxMinX) boxMinX = cx
        if (cy < boxMinY) boxMinY = cy
        if (cx > boxMaxX) boxMaxX = cx
        if (cy > boxMaxY) boxMaxY = cy
        const neighbors = [index - 1, index + 1, index - width, index + width]
        for (const nextIndex of neighbors) {
          if (nextIndex < 0 || nextIndex >= mask.length || !mask[nextIndex] || label[nextIndex]) continue
          const nx = nextIndex % width
          if (Math.abs(nx - cx) > 1) continue
          label[nextIndex] = next
          queue.push(nextIndex)
        }
      }
      sizes.push(count)
      bounds.push({ minX: boxMinX, minY: boxMinY, maxX: boxMaxX, maxY: boxMaxY })
    }
  }

  let bodyId = 0
  for (let id = 1; id < sizes.length; id++) {
    if ((sizes[id] ?? 0) > (sizes[bodyId] ?? 0)) bodyId = id
  }
  const body = bounds[bodyId]
  let hatId = 0
  if (body) {
    for (let id = 1; id < sizes.length; id++) {
      if (id === bodyId || (sizes[id] ?? 0) < 4) continue
      const box = bounds[id]
      if (!box || box.maxY > body.minY + 1) continue
      if (box.maxX < body.minX || box.minX > body.maxX) continue
      if (!hatId || (sizes[id] ?? 0) > (sizes[hatId] ?? 0)) hatId = id
    }
  }

  const kind = new Uint8Array(width * height)
  for (let index = 0; index < kind.length; index++) {
    if (label[index] === bodyId) kind[index] = 1
    else if (hatId && label[index] === hatId) kind[index] = 2
  }
  for (let x = 0; x < width; x++) {
    let hatBottom = -1
    for (let y = 0; y < height; y++) {
      if (kind[y * width + x] === 2) hatBottom = y
    }
    if (hatBottom < 0) continue
    for (let y = hatBottom + 1; y <= hatBottom + 2 && y < height; y++) {
      if (kind[y * width + x] !== 0) break
      kind[y * width + x] = 3
    }
  }

  const outside = new Uint8Array(width * height)
  const outsideQueue: number[] = []
  const markOutside = (index: number) => {
    if (index < 0 || index >= kind.length || kind[index] !== 0 || outside[index]) return
    outside[index] = 1
    outsideQueue.push(index)
  }
  for (let x = 0; x < width; x++) {
    markOutside(x)
    markOutside((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    markOutside(y * width)
    markOutside(y * width + width - 1)
  }
  while (outsideQueue.length > 0) {
    const index = outsideQueue.pop() ?? 0
    const x = index % width
    markOutside(index - width)
    markOutside(index + width)
    if (x > 0) markOutside(index - 1)
    if (x + 1 < width) markOutside(index + 1)
  }
  for (let index = 0; index < kind.length; index++) {
    if (kind[index] === 0 && !outside[index]) kind[index] = 4
  }

  const ctx = canvas.getContext("2d")
  if (!ctx) return canvas
  const out = ctx.createImageData(width, height)
  const palette = [null, BODY, HAT, BRIM, EYE]
  for (let index = 0; index < kind.length; index++) {
    const color = palette[kind[index] ?? 0]
    if (!color) continue
    const dest = index * 4
    out.data[dest] = color[0]
    out.data[dest + 1] = color[1]
    out.data[dest + 2] = color[2]
    out.data[dest + 3] = color[3]
  }
  ctx.putImageData(out, 0, 0)
  return canvas
}

function copyCanvas(source: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) return canvas
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(source, 0, 0, w, h)
  return canvas
}

function shiftLegs(source: HTMLCanvasElement, rows: number, dx: number): HTMLCanvasElement {
  const canvas = copyCanvas(source, source.width, source.height)
  const ctx = canvas.getContext("2d")
  if (!ctx) return canvas
  const cut = Math.max(0, source.height - rows)
  const legs = ctx.getImageData(0, cut, source.width, rows)
  ctx.clearRect(0, cut, source.width, rows)
  const moved = ctx.createImageData(source.width, rows)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < source.width; x++) {
      const to = x + dx
      if (to < 0 || to >= source.width) continue
      const from = (y * source.width + x) * 4
      const dest = (y * source.width + to) * 4
      moved.data[dest] = legs.data[from] ?? 0
      moved.data[dest + 1] = legs.data[from + 1] ?? 0
      moved.data[dest + 2] = legs.data[from + 2] ?? 0
      moved.data[dest + 3] = legs.data[from + 3] ?? 0
    }
  }
  ctx.putImageData(moved, 0, cut)
  return canvas
}

function paintEye(source: HTMLCanvasElement, color: [number, number, number, number]): HTMLCanvasElement {
  const canvas = copyCanvas(source, source.width, source.height)
  const ctx = canvas.getContext("2d")
  if (!ctx) return canvas
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const y0 = Math.floor(canvas.height * 0.16)
  const y1 = Math.floor(canvas.height * 0.32)
  const x0 = Math.floor(canvas.width * 0.5)
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < canvas.width; x++) {
      const index = (y * canvas.width + x) * 4
      const r = image.data[index] ?? 0
      const g = image.data[index + 1] ?? 0
      const b = image.data[index + 2] ?? 0
      const a = image.data[index + 3] ?? 0
      if (a < 200 || r > 30 || g > 30 || b > 30) continue
      image.data[index] = color[0]
      image.data[index + 1] = color[1]
      image.data[index + 2] = color[2]
      image.data[index + 3] = color[3]
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

/** Dibuja public/dinogame.svg y arma correr, saltar y agacharse. El SVG es la silueta negra; el gorro se pinta aquí. */
export function mountChristmasDino(image: HTMLImageElement) {
  const detailed = rasterDino(image, 32, 40)
  const run = copyCanvas(detailed, RUN_W, RUN_H)
  const duck = copyCanvas(run, DUCK_W, DUCK_H)
  DINO.run[0].sprite.bitmap = run
  DINO.jump.sprite.bitmap = run
  DINO.run[1].sprite.bitmap = shiftLegs(run, 4, 2)
  DINO.dead.sprite.bitmap = paintEye(run, [255, 49, 49, 255])
  DINO.blink.sprite.bitmap = paintEye(run, [40, 40, 40, 255])
  DINO.duck[0].sprite.bitmap = duck
  DINO.duck[1].sprite.bitmap = shiftLegs(duck, 3, 2)
}

/** Iconos de Icons8 en `public`. El árbol se usa chico y alto. */
export const HAZARD_SRC = {
  tree: "/icons8-árbol-de-navidad-48.png",
  gift: "/icons8-regalo-de-navidad-48.png",
  chimney: "/icons8-chimenea-48.png",
  deer: "/icons8-deer-48.png",
  flake: "/icons8-copo-de-nieve-48.png",
  star: "/icons8-estrella-de-navidad-48.png",
  angel: "/icons8-698-0-73617-angel-mensajería-48.png",
  grinch: "/icons8-grinch.svg",
} as const

export const HAZARDS = {
  treeS: frameFromGeometry(HAZARD_GEOM["tree-s"]),
  treeL: frameFromGeometry(HAZARD_GEOM["tree-l"]),
  gift: frameFromGeometry(HAZARD_GEOM.gift),
  chimney: frameFromGeometry(HAZARD_GEOM.chimney),
  deer: frameFromGeometry(HAZARD_GEOM.deer),
  flake: frameFromGeometry(HAZARD_GEOM.flake),
  star: frameFromGeometry(HAZARD_GEOM.star),
  angel: frameFromGeometry(HAZARD_GEOM.angel),
  grinch: frameFromGeometry(HAZARD_GEOM.grinch),
}

export const HAZARD_FRAME: Record<HazardId, Frame> = {
  "tree-s": HAZARDS.treeS,
  "tree-l": HAZARDS.treeL,
  gift: HAZARDS.gift,
  chimney: HAZARDS.chimney,
  deer: HAZARDS.deer,
  flake: HAZARDS.flake,
  star: HAZARDS.star,
  angel: HAZARDS.angel,
  grinch: HAZARDS.grinch,
}

type HazardKey = keyof typeof HAZARDS

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`No se pudo cargar ${src}`))
    image.src = encodeURI(asset(src))
  })
}

/** Carga el dinosaurio y los iconos de Icons8 antes de abrir el juego. */
export function loadChristmasArt() {
  const icons = (Object.keys(HAZARD_SRC) as (keyof typeof HAZARD_SRC)[]).map(async (key) => {
    const image = await loadImage(HAZARD_SRC[key])
    return [key, image] as const
  })
  return Promise.all([loadImage("/dinogame.svg"), Promise.all(icons)]).then(([dino, pairs]) => {
    mountChristmasDino(dino)
    mountChristmasIcons(Object.fromEntries(pairs) as Record<keyof typeof HAZARD_SRC, HTMLImageElement>)
  })
}

function mountChristmasIcons(images: Record<keyof typeof HAZARD_SRC, HTMLImageElement>) {
  const source: Record<HazardKey, HTMLImageElement> = {
    treeS: images.tree,
    treeL: images.tree,
    gift: images.gift,
    chimney: images.chimney,
    deer: images.deer,
    flake: images.flake,
    star: images.star,
    angel: images.angel,
    grinch: images.grinch,
  }
  for (const key of Object.keys(HAZARDS) as HazardKey[]) {
    const hazard = HAZARDS[key]
    const art = rasterIcon(source[key], hazard.sprite.w, hazard.sprite.h)
    hazard.sprite.bitmap = fitIntoBox(art, hazard.sprite.w, hazard.sprite.h)
  }
}

/** Centra el icono rasterizado dentro de las dimensiones fijas del hitbox determinista. */
function fitIntoBox(art: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  if (art.width === w && art.height === h) return art
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) return art
  ctx.imageSmoothingEnabled = false
  const dx = Math.floor((w - art.width) / 2)
  const dy = h - art.height
  ctx.drawImage(art, dx, dy)
  return canvas
}

function rasterIcon(image: HTMLImageElement, maxW: number, maxH: number): HTMLCanvasElement {
  const sw = image.naturalWidth || image.width || 48
  const sh = image.naturalHeight || image.height || 48
  const source = document.createElement("canvas")
  source.width = sw
  source.height = sh
  const sourceCtx = source.getContext("2d", { willReadFrequently: true })
  const empty = document.createElement("canvas")
  empty.width = maxW
  empty.height = maxH
  if (!sourceCtx) return empty
  sourceCtx.drawImage(image, 0, 0, sw, sh)
  const pixels = sourceCtx.getImageData(0, 0, sw, sh).data
  let minX = sw
  let minY = sh
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if ((pixels[(y * sw + x) * 4 + 3] ?? 0) < 32) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return empty
  const cropW = maxX - minX + 1
  const cropH = maxY - minY + 1
  const artMaxW = Math.max(1, maxW - 2)
  const artMaxH = Math.max(1, maxH - 2)
  const scale = Math.min(artMaxW / cropW, artMaxH / cropH)
  const dw = Math.max(1, Math.round(cropW * scale))
  const dh = Math.max(1, Math.round(cropH * scale))
  const art = document.createElement("canvas")
  art.width = dw
  art.height = dh
  const artCtx = art.getContext("2d")
  if (!artCtx) return empty
  artCtx.imageSmoothingEnabled = true
  artCtx.imageSmoothingQuality = "high"
  artCtx.drawImage(source, minX, minY, cropW, cropH, 0, 0, dw, dh)
  return outline(art)
}

function outline(art: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = art.width + 2
  canvas.height = art.height + 2
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return art
  ctx.drawImage(art, 1, 1)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { data, width, height } = image
  const alphaAt = (x: number, y: number) => data[(y * width + x) * 4 + 3] ?? 0
  const edge: number[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alphaAt(x, y) > 32) continue
      const near =
        (x > 0 && alphaAt(x - 1, y) > 80) ||
        (x + 1 < width && alphaAt(x + 1, y) > 80) ||
        (y > 0 && alphaAt(x, y - 1) > 80) ||
        (y + 1 < height && alphaAt(x, y + 1) > 80)
      if (near) edge.push(y * width + x)
    }
  }
  for (const index of edge) {
    const dest = index * 4
    data[dest] = 30
    data[dest + 1] = 41
    data[dest + 2] = 59
    data[dest + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}
