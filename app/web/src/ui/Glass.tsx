import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { GlassLayer } from '../components/liquid-glass/glass-layer'

/** 在一个区域里关掉 WebGL 玻璃层（长列表、弹层内部等），改用轻量 CSS。 */
export const FlatGlass = createContext(false)

type DivProps = {
  className?: string
  style?: CSSProperties
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void
  children?: ReactNode
  [key: string]: unknown
}

export function GlassDiv({ className = '', children, ...rest }: DivProps) {
  const flat = useContext(FlatGlass)
  if (flat) return <div className={className} {...rest}>{children}</div>
  return (
    <div data-glass-host className={className} {...rest}>
      <GlassLayer swell={false} pull={false} />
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
  [key: string]: unknown
}

export function GlassButton({ className = '', children, ...rest }: BtnProps) {
  const flat = useContext(FlatGlass)
  if (flat) return <button className={className} {...rest}>{children}</button>
  return (
    <button data-glass-host className={className} {...rest}>
      <GlassLayer pull={false} />
      {children}
    </button>
  )
}
