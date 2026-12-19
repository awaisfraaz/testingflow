import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { useAuth } from '@/context/AuthContext'

export default function Shell() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (main.current) main.current.scrollTop = 0
    setMenuOpen(false)
  }, [pathname])

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg md:pl-16"
      onKeyDown={(event) => {
        if (menuOpen && event.key === 'Escape' && menuButton.current?.getClientRects().length) {
          setMenuOpen(false)
          menuButton.current.focus()
        }
      }}>
      <a href="#staff-content" onClick={(event) => { event.preventDefault(); main.current?.focus() }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-40 focus:rounded-input focus:bg-surface focus:p-3">
        Skip to main content
      </a>
      <Topbar user={user} menuButton={menuButton} menuOpen={menuOpen}
        toggleMenu={() => setMenuOpen((open) => !open)} />
      <Sidebar menuOpen={menuOpen} onNavigate={() => {
        if (menuOpen) {
          setMenuOpen(false)
          if (menuButton.current?.getClientRects().length) main.current?.focus({ preventScroll: true })
        }
      }} />
      <main id="staff-content" ref={main} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3 focus:outline-none sm:p-6 md:p-8">
        <Outlet />
      </main>
    </div>
  )
}
