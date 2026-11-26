import { useRef, useState, type KeyboardEvent, type PropsWithChildren, type ReactNode } from 'react'

interface DropdownItem {
  id: string
  label: string
  icon?: ReactNode
  onSelect: () => void
}

interface DropdownProps {
  label: string
  items: DropdownItem[]
  children?: ReactNode
}

export function Dropdown({ children, items, label }: PropsWithChildren<DropdownProps>) {
  const [open, setOpen] = useState(false)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || items.length === 0) return

    event.preventDefault()
    const currentIndex = itemRefs.current.findIndex((item) => item === document.activeElement)
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const nextIndex = (currentIndex + direction + items.length) % items.length
    itemRefs.current[nextIndex]?.focus()
  }

  return (
    <div className="dropdown">
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className="icon-button"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {children ?? label}
        <span className="sr-only">{label}</span>
      </button>
      {open ? (
        <div className="dropdown__menu" onKeyDown={handleMenuKeyDown} role="menu">
          {items.map((item, index) => (
            <button
              className="dropdown__item"
              key={item.id}
              onClick={() => {
                item.onSelect()
                setOpen(false)
              }}
              ref={(node) => {
                itemRefs.current[index] = node
              }}
              role="menuitem"
              type="button"
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
