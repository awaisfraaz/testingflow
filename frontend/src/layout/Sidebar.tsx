import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  MessageCircle,
  FileText,
  ShoppingCart,
  Package,
  Users,
  LogOut,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { ProjectLogo } from '@/components/project-logo'

type NavItem = {
  label: string
  href: string
  icon: React.ElementType
  adminOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Conversations', href: '/conversations', icon: MessageCircle },
  { label: 'E-Slips', href: '/e-slips', icon: FileText },
  { label: 'Orders', href: '/orders', icon: ShoppingCart },
  { label: 'Products & Inventory', href: '/products', icon: Package, adminOnly: true },
  { label: 'Employees', href: '/employees', icon: Users, adminOnly: true },
]

export default function Sidebar({ menuOpen, onNavigate }: { menuOpen: boolean; onNavigate: () => void }) {
  const { user, logout } = useAuth()
  const role = user?.role

  return (
    <aside id="staff-navigation" className={(menuOpen ? 'flex ' : 'hidden ') +
      'max-h-[65dvh] shrink-0 flex-col border-b border-white/15 bg-sidebar md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-16 md:max-h-none md:border-b-0 md:border-r'}>
      <div className="hidden h-16 shrink-0 items-center justify-center border-b border-white/15 md:flex">
        <ProjectLogo alt="TijaratFlow" className="w-10" />
      </div>

      <nav aria-label="Main navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-2 md:py-4">
        {NAV_ITEMS.filter((item) => role && (!item.adminOnly || role === 'Admin')).map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.href}
              to={item.href}
              end
              title={item.label}
              onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onNavigate() }}
              className={({ isActive }) => 'group flex min-h-11 w-full items-center gap-3 rounded-input p-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent md:justify-center ' +
                (isActive ? 'border-r-2 border-accent bg-white/10 text-accent' : 'text-white/80 hover:bg-white/10 hover:text-white')}
            >
              <Icon className="h-5 w-5 shrink-0 transition-transform duration-200 motion-safe:group-hover:scale-110" aria-hidden />
              <span className="md:sr-only">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <div className="shrink-0 border-t border-white/15 p-2">
        <button
          type="button"
          onClick={logout}
          title="Sign out"
          className="flex min-h-11 w-full items-center gap-3 rounded-input p-2.5 text-sm text-red-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent md:justify-center"
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden />
          <span className="md:sr-only">Sign out</span>
        </button>
      </div>
    </aside>
  )
}
