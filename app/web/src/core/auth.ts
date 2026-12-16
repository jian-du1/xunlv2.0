/* 寻律 2.0 — 139 登录凭证（请求头文本，每行 K: V） */
import { bridge } from './native'

const LS_KEY = 'xunlv_auth'

export function readAuth(): string {
  const b = bridge()
  if (b) return b.auth() || ''
  return localStorage.getItem(LS_KEY) || ''
}

export function writeAuth(text: string): void {
  const b = bridge()
  if (b) {
    if (text.trim()) b.setAuth(text)
    else b.clearAuth()
  } else {
    localStorage.setItem(LS_KEY, text)
  }
}

export function clearAuth(): void {
  const b = bridge()
  if (b) b.clearAuth()
  else localStorage.removeItem(LS_KEY)
}

export function isLoggedIn(text: string): boolean {
  return !!text && text.length > 20
}

/** 从 Authorization: Basic base64(pc:手机号:token) 中取手机号 */
export function accountOf(text: string): string {
  for (const line of text.split('\n')) {
    const i = line.indexOf(':')
    if (i <= 0) continue
    if (line.slice(0, i).trim().toLowerCase() !== 'authorization') continue
    try {
      const v = line.slice(i + 1).trim()
      const b64 = v.includes(' ') ? v.slice(v.lastIndexOf(' ') + 1) : v
      const raw = atob(b64)
      const parts = raw.split(':')
      if (parts.length >= 2 && /^\d{5,15}$/.test(parts[1])) return parts[1]
    } catch {
      /* ignore */
    }
  }
  return ''
}
