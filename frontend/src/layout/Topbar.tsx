import type { RefObject } from 'react'
import { Menu, X } from 'lucide-react'
import { ProjectLogo } from '@/components/project-logo'
import { Badge } from '@/components/ui/badge'
import type { User } from '@/types'

export default function Topbar({ user, menuButton, menuOpen, toggleMenu }: {
  user: User | null
  menuButton: RefObject<HTMLButtonElement>
  menuOpen: boolean
  toggleMenu: () => void
}) {
  return (
    <header className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface/95 px-3 shadow-sm sm:px-4">
      <div className="flex items-center gap-2">
        <button ref={menuButton} type="button" aria-expanded={menuOpen} aria-controls="staff-navigation" onClick={toggleMenu}
          className="inline-flex min-h-11 items-center gap-2 rounded-input px-2 text-sm font-medium text-text hover:bg-bg md:hidden">
          {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          Menu
        </button>
        <ProjectLogo alt="TijaratFlow" className="md:hidden" />
      </div>
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex min-w-0 items-center gap-2 pl-2 border-l border-border">
          <div className="min-w-0 text-left">
            <p className="max-w-36 truncate text-xs font-semibold text-text sm:max-w-56" title={user?.name}>{user?.name}</p>
            <Badge
              variant={user?.role === 'Admin' ? 'secondary' : 'info'}
            >
              {user?.role}
            </Badge>
          </div>
          <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold shrink-0">
            {user?.name?.charAt(0)}
          </div>
        </div>
      </div>
    </header>
  )
}
