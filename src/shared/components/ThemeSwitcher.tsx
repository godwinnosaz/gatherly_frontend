import { Moon, Sun } from 'lucide-react'
import { Button } from './Button'
import { useTheme } from '../theme/ThemeProvider'

export function ThemeSwitcher() {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'light' ? 'dark' : 'light'
  return (
    <Button
      aria-label={`Switch to ${nextTheme} theme`}
      aria-pressed={theme === 'dark'}
      onClick={toggleTheme}
      size="small"
      variant="ghost"
    >
      {theme === 'light' ? (
        <Moon aria-hidden="true" size={17} />
      ) : (
        <Sun aria-hidden="true" size={17} />
      )}
      <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
    </Button>
  )
}
