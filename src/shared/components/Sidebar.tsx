import type { PropsWithChildren, ReactNode } from 'react'
import { NavLink } from 'react-router-dom'

export interface SidebarLinkItem {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
  section?: string
}

interface SidebarProps {
  label: string
  brand: string
  logoSrc: string
  links: SidebarLinkItem[]
  open: boolean
  onNavigate: () => void
  footer?: ReactNode
}

export function Sidebar({
  brand,
  footer,
  label,
  links,
  logoSrc,
  onNavigate,
  open,
}: PropsWithChildren<SidebarProps>) {
  const sections = links.reduce<Array<{ title?: string; links: SidebarLinkItem[] }>>((groups, link) => {
    const title = link.section
    const current = groups[groups.length - 1]
    if (current && current.title === title) {
      current.links.push(link)
    } else {
      groups.push({ title, links: [link] })
    }
    return groups
  }, [])

  return (
    <>
      <button
        aria-label="Close navigation"
        className="sidebar-backdrop"
        data-open={open}
        hidden={!open}
        onClick={onNavigate}
        tabIndex={open ? 0 : -1}
        type="button"
      />
      <aside
        aria-label={label}
        className="app-sidebar"
        data-open={open}
        id="app-sidebar"
      >
        <div className="sidebar-brand">
          <img alt="" className="brand-mark" src={logoSrc} />
          <span>{brand}</span>
        </div>
        <nav aria-label={`${label} links`} className="sidebar-nav">
          {sections.map(({ links: sectionLinks, title }, index) => (
            <div className="sidebar-nav__section" key={title ?? `section-${index}`}>
              {title ? <h2 className="sidebar-nav__heading">{title}</h2> : null}
              <div className="sidebar-nav__items">
                {sectionLinks.map(({ end, icon, label: linkLabel, to }) => (
                  <NavLink
                    aria-label={linkLabel}
                    className="sidebar-link"
                    end={end}
                    key={to}
                    onClick={onNavigate}
                    to={to}
                  >
                    {icon}
                    <span>{linkLabel}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        {footer ? <div className="sidebar-footer">{footer}</div> : null}
      </aside>
    </>
  )
}
