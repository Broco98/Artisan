export const MAX_LONG_SIDE = 2560

const REENCODE_QUALITY = 0.85

export class UnreadableImageError extends Error {
  constructor(cause: unknown) {
    super('그림으로 읽을 수 없는 파일', { cause })
    this.name = 'UnreadableImageError'
  }
}

export async function shrinkImage(file: Blob): Promise<Blob> {
  if (await hasGifSignature(file)) return file

  const bitmap = await uprightBitmap(file)
  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(bitmap.width, bitmap.height))
  const whole = { x: 0, y: 0, width: bitmap.width, height: bitmap.height }
  return reencodeWithoutExif(bitmap, whole, scale)
}

export async function cropToSquare(file: Blob, side: number): Promise<Blob> {
  const bitmap = await uprightBitmap(file)
  const short = Math.min(bitmap.width, bitmap.height)
  const middle = {
    x: (bitmap.width - short) / 2,
    y: (bitmap.height - short) / 2,
    width: short,
    height: short,
  }
  return reencodeWithoutExif(bitmap, middle, Math.min(1, side / short))
}

async function uprightBitmap(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch (e) {
    throw new UnreadableImageError(e)
  }
}

interface Part {
  x: number
  y: number
  width: number
  height: number
}

async function reencodeWithoutExif(bitmap: ImageBitmap, part: Part, scale: number): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(part.width * scale))
  canvas.height = Math.max(1, Math.round(part.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2d를 쓸 수 없다')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, part.x, part.y, part.width, part.height, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const webpOrPngFallback = await toBlob(canvas, 'image/webp')
  if (webpOrPngFallback?.type === 'image/webp') return webpOrPngFallback

  paintWhiteBehindTransparency(ctx, canvas)
  const jpeg = await toBlob(canvas, 'image/jpeg')
  if (!jpeg) throw new Error('그림을 JPEG로 만들지 못했다')
  return jpeg
}

function paintWhiteBehindTransparency(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
}

async function hasGifSignature(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  return String.fromCharCode(...head) === 'GIF8'
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, REENCODE_QUALITY))
}
