import type { Locator } from '@playwright/test'

type Channels = number[]

function luminance(channels: Channels): number {
  const [r, g, b] = channels
    .slice(0, 3)
    .map((value) => value / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastBetween(one: Channels, other: Channels): number {
  const [lighter, darker] = [luminance(one), luminance(other)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

export async function textContrast(text: Locator): Promise<number> {
  const { color, background } = await text.evaluate((element) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const pen = canvas.getContext('2d', { willReadFrequently: true })!
    const channelsOf = (color: string) => {
      pen.clearRect(0, 0, 1, 1)
      pen.fillStyle = color
      pen.fillRect(0, 0, 1, 1)
      return [...pen.getImageData(0, 0, 1, 1).data]
    }
    let background = [255, 255, 255, 255]
    for (let parent: Element | null = element; parent; parent = parent.parentElement) {
      const painted = channelsOf(getComputedStyle(parent).backgroundColor)
      if (painted[3] === 0) continue
      background = painted
      break
    }
    return { color: channelsOf(getComputedStyle(element).color), background }
  })
  return contrastBetween(color, background)
}

export async function drawnContrast(icon: Locator): Promise<number> {
  const png = (await icon.screenshot()).toString('base64')
  const { ink, background } = await icon.page().evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    const picture = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const canvas = document.createElement('canvas')
    canvas.width = picture.width
    canvas.height = picture.height
    const pen = canvas.getContext('2d')!
    pen.drawImage(picture, 0, 0)
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height)
    const areas = new Map<string, number>()
    for (let at = 0; at < data.length; at += 4) {
      const color = data.slice(at, at + 3).join()
      areas.set(color, (areas.get(color) ?? 0) + 1)
    }
    const corner = data.slice(0, 3).join()
    areas.delete(corner)
    const [widest] = [...areas].sort(([, a], [, b]) => b - a)
    return { ink: widest[0].split(',').map(Number), background: corner.split(',').map(Number) }
  }, png)
  return contrastBetween(ink, background)
}
