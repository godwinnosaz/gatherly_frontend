import { AlertCircle, Inbox } from 'lucide-react'
import type { ReactNode } from 'react'

interface LoadingIndicatorProps {
  label?: string
}

export function LoadingIndicator({ label = 'Loading' }: LoadingIndicatorProps) {
  return (
    <div aria-label={label} className="status-panel status-panel--loading" role="status">
      <span aria-hidden="true" className="brand-loader">
        <span className="brand-loader__orbit" />
        <img alt="" className="brand-loader__logo" src="/brand/gatherly-logo.png" />
      </span>
      <span className="brand-loader__label">{label}</span>
    </div>
  )
}

interface EmptyStateProps {
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ action, description, title }: EmptyStateProps) {
  return (
    <section className="status-panel" aria-live="polite">
      <Inbox aria-hidden="true" className="status-panel__icon" size={24} />
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </section>
  )
}

interface ErrorStateProps {
  title?: string
  message: string
  action?: ReactNode
}

export function ErrorState({
  action,
  message,
  title = 'Something went wrong',
}: ErrorStateProps) {
  return (
    <section className="status-panel" role="alert">
      <AlertCircle aria-hidden="true" className="status-panel__icon" size={24} />
      <h2>{title}</h2>
      <p>{message}</p>
      {action}
    </section>
  )
}
