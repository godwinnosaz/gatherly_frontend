import type { ButtonHTMLAttributes, PropsWithChildren } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'small' | 'medium'
}

export function Button({
  children,
  className = '',
  size = 'medium',
  variant = 'primary',
  ...props
}: PropsWithChildren<ButtonProps>) {
  return (
    <button
      className={`button button--${variant} ${size === 'small' ? 'button--small' : ''} ${className}`.trim()}
      type={props.type ?? 'button'}
      {...props}
    >
      {children}
    </button>
  )
}
