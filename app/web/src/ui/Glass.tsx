import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { GlassLayer, type GlassLayerProps } from '../components/liquid-glass/glass-layer'

/** 在一个区域里关掉 WebGL 玻璃层（保留给特殊场景）。 */
export const FlatGlass = createContext(false)

type DivProps = {
  className?: string
  style?: CSSProperties
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void
  children?: ReactNode
  glass?: Partial<GlassLayerProps>
  [key: string]: unknown
}

export function GlassDiv({ className = '', children, glass, ...rest }: DivProps) {
  const flat = useContext(FlatGlass)
  if (flat) return <div className={className} {...rest}>{children}</div>
  return (
    <div data-glass-host className={className} {...rest}>
      <GlassLayer swell={false} pull={false} {...(glass || {})} />
      {children}
    </div>
  )
}

type BtnProps = {
  className?: string
  style?: CSSProperties
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void
  disabled?: boolean
  children?: ReactNode
  glass?: Partial<GlassLayerProps>
  [key: string]: unknown
}

export function GlassButton({ className = '', children, glass, ...rest }: BtnProps) {
  const flat = useContext(FlatGlass)
  if (flat) return <button className={className} {...rest}>{children}</button>
  const tinted = /(^|\s)(primary|on|act)(\s|$)/.test(className) || className.includes('xlv-chip')
  return (
    <button data-glass-host className={className} {...rest}>
      <GlassLayer pull={false} material={tinted ? 'tinted' : 'clear'} {...(glass || {})} />
      {children}
    </button>
  )
}
