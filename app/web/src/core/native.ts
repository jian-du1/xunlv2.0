/* 寻律 2.0 — 原生桥封装。页面通过 window.XunLv 调原生；原生通过 __xunlvEvent 回传。 */

export interface NativeBridge {
  version(): string
  info(): string
  http(id: string, url: string, headers: string, body: string): void
  api(id: string, path: string, body: string): void
  download(id: string, path: string, name: string, linkId: string): void
  auth(): string
  setAuth(text: string): void
  clearAuth(): void
  login(): void
  openUrl(url: string): void
  diag(): string
  libs(): string
  lib(id: string): string
  saveLib(id: string, name: string, files: number, dirs: number, linkId: string, json: string): boolean
  delLib(id: string): boolean
  pickWallpaper(): void
  hasWallpaper(): boolean
  wallpaper(): string
  clearWallpaper(): void
  backHandler(on: boolean): void
  exit(): void
  toast(msg: string): void
}

declare global {
  interface Window {
    XunLv?: NativeBridge
    __xunlvEvent?: (name: string, data: any) => void
    __xunlvBack?: () => void
  }
}

export function bridge(): NativeBridge | undefined {
  return typeof window !== 'undefined' ? window.XunLv : undefined
}

export function hasNative(): boolean {
  return !!bridge()
}

type Waiter = { resolve: (v: any) => void; reject: (e: Error) => void }
const waiting = new Map<string, Waiter>()
const listeners = new Map<string, Set<(data: any) => void>>()
let seq = 0

export function initNative(): void {
  if (typeof window === 'undefined') return
  window.__xunlvEvent = (name: string, data: any) => {
    if (name === 'http' || name === 'api' || name === 'download') {
      const w = waiting.get(data && data.id)
      if (!w) return
      waiting.delete(data.id)
      if (data.ok) w.resolve(data)
      else w.reject(new Error(data.error || '请求失败'))
      return
    }
    const set = listeners.get(name)
    if (set) set.forEach(cb => cb(data))
  }
}

export function onNative(name: string, cb: (data: any) => void): () => void {
  if (!listeners.has(name)) listeners.set(name, new Set())
  listeners.get(name)!.add(cb)
  return () => { listeners.get(name)?.delete(cb) }
}

function call(kind: 'http' | 'api' | 'download', invoke: (id: string) => void): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!bridge()) { reject(new Error('无原生接口')); return }
    const id = kind + (++seq)
    waiting.set(id, { resolve, reject })
    try {
      invoke(id)
    } catch (e) {
      waiting.delete(id)
      reject(e instanceof Error ? e : new Error(String(e)))
    }
  })
}

export function httpPost(url: string, headers: string, body: string): Promise<string> {
  return call('http', id => bridge()!.http(id, url, headers, body)).then(d => d.body as string)
}

export function cloudApi(path: string, body: string): Promise<string> {
  return call('api', id => bridge()!.api(id, path, body)).then(d => d.body as string)
}

export function nativeDownload(path: string, name: string, linkId: string): Promise<{ url: string }> {
  return call('download', id => bridge()!.download(id, path, name, linkId)) as Promise<{ url: string }>
}
