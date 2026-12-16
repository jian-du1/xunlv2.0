/* 寻律 2.0 — 背景图片（原生选图 / 浏览器文件选择） */
import { bridge } from './native'

export function nativeHasWallpaper(): boolean {
  return !!bridge()?.hasWallpaper()
}

export function nativeWallpaperData(): string {
  return bridge()?.wallpaper() || ''
}

export function nativePickWallpaper(): boolean {
  const b = bridge()
  if (!b) return false
  b.pickWallpaper()
  return true
}

export function nativeClearWallpaper(): void {
  bridge()?.clearWallpaper()
}

/** 把任意图片缩到最长边 max，返回 JPEG dataURL 与已解码的 img */
export function shrinkImage(src: string, max = 1080, quality = 0.82): Promise<{ data: string; img: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      try {
        const k = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * k))
        canvas.height = Math.max(1, Math.round(img.height * k))
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve({ data: canvas.toDataURL('image/jpeg', quality), img })
      } catch (e) {
        reject(e)
      }
    }
    img.onerror = () => reject(new Error('图片读不出来'))
    img.src = src
  })
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result || ''))
    fr.onerror = () => reject(new Error('读取文件失败'))
    fr.readAsDataURL(file)
  })
}
