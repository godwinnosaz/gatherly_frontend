import type { HTMLAttributes, PropsWithChildren } from 'react'

export type BadgeTone = 'brand' | 'neutral' | 'warning' | 'danger'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
}

export function Badge({
  children,
  className = '',
  tone = 'brand',
  ...props
}: PropsWithChildren<BadgeProps>) {
  return (
    <span className={`badge ${tone === 'brand' ? '' : `badge--${tone}`} ${className}`.trim()} {...props}>
      {children}
    </span>
  )
}
