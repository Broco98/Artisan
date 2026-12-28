import type { Locator } from '@playwright/test'

export function textContrast(text: Locator): Promise<number> {
  return text.evaluate((element) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const pen = canvas.getContext('2d', { willReadFrequently: true })!
    const channelsOf = (color: string) => {
      pen.clearRect(0, 0, 1, 1)
      pen.fillStyle = color
      pen.fillRect(0, 0, 1, 1)
      return [...pen.getImageData(0, 0, 1, 1).data]
    }
    const luminance = (channels: number[]) => {
      const [r, g, b] = channels
        .slice(0, 3)
        .map((value) => value / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    let background = [255, 255, 255, 255]
    for (let parent: Element | null = element; parent; parent = parent.parentElement) {
      const painted = channelsOf(getComputedStyle(parent).backgroundColor)
      if (painted[3] === 0) continue
      background = painted
      break
    }
    const [lighter, darker] = [luminance(channelsOf(getComputedStyle(element).color)), luminance(background)].sort(
      (a, b) => b - a,
    )
    return (lighter + 0.05) / (darker + 0.05)
  })
}
