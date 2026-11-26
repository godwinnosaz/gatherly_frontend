import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

interface LabeledControlProps {
  id: string
  label: string
  error?: string
  children: ReactNode
}

function LabeledControl({ id, label, error, children }: LabeledControlProps) {
  const errorId = error ? `${id}-error` : undefined
  return (
    <label className="form-control" htmlFor={id}>
      <span>{label}</span>
      {children}
      {error ? (
        <span className="form-control__error" id={errorId}>
          {error}
        </span>
      ) : null}
    </label>
  )
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export function Input({ error, id, label, ...props }: InputProps) {
  if (!id) {
    throw new Error('Input requires a stable id')
  }
  const errorId = error ? `${id}-error` : undefined
  return (
    <LabeledControl id={id} label={label} error={error}>
      <input
        aria-describedby={errorId}
        aria-invalid={Boolean(error)}
        className="form-control__input"
        id={id}
        {...props}
      />
    </LabeledControl>
  )
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  error?: string
  children: ReactNode
}

export function Select({ children, error, id, label, ...props }: SelectProps) {
  if (!id) {
    throw new Error('Select requires a stable id')
  }
  const errorId = error ? `${id}-error` : undefined
  return (
    <LabeledControl id={id} label={label} error={error}>
      <select
        aria-describedby={errorId}
        aria-invalid={Boolean(error)}
        className="form-control__input"
        id={id}
        {...props}
      >
        {children}
      </select>
    </LabeledControl>
  )
}
