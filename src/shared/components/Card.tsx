import type { HTMLAttributes, PropsWithChildren } from 'react'

interface CardProps extends HTMLAttributes<HTMLElement> {
  padded?: boolean
}

export function Card({
  children,
  className = '',
  padded = true,
  ...props
}: PropsWithChildren<CardProps>) {
  return (
    <section
      className={`card ${padded ? 'card--padded' : ''} ${className}`.trim()}
      {...props}
    >
      {children}
    </section>
  )
}
