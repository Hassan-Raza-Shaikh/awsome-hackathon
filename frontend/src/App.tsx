import { NavLink, Outlet, Route, Routes, Link, useLocation } from 'react-router-dom'
import { DemoBadge } from './components/ui'
import { Toaster } from './components/toast'
import { Dashboard } from './pages/Dashboard'
import { Customers } from './pages/Customers'
import { CustomerLedger } from './pages/CustomerLedger'
import { Entry } from './pages/Entry'
import { ProposalPage } from './pages/ProposalPage'
import { StatementPage } from './pages/Statement'
import { Audit } from './pages/Audit'
import { ExportPage } from './pages/Export'

const NAV = [
  { to: '/', label: 'Overview', short: 'Home', icon: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { to: '/entry', label: 'New entry', short: 'Bolo', icon: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0m6 6v3' },
  { to: '/customers', label: 'Customers', short: 'Customers', icon: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m6.5-9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 19v-1a4 4 0 0 0-3-3.87M15.5 3.13a3.5 3.5 0 0 1 0 6.74' },
  { to: '/export', label: 'Export', short: 'Export', icon: 'M12 4v11m0 0-4-4m4 4 4-4M5 19h14' },
  { to: '/audit', label: 'Activity log', short: 'Log', icon: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9h6m-6 4h4' },
]
const TITLES: [RegExp, string][] = [[/^\/$/, 'Overview'], [/^\/entry/, 'New entry'], [/^\/customers\/./, 'Customer'], [/^\/customers/, 'Customers'], [/^\/audit/, 'Activity log'], [/^\/export/, 'Export'], [/^\/p\//, 'Review entry']]

function Icon({ d, className = 'h-4 w-4' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 24" className="h-6 w-6 text-white" fill="currentColor"><path d="M12 2 22 20H2z" /></svg>
      <span className="text-[15px] font-semibold tracking-tight">UdhaarOS</span>
    </Link>
  )
}

function Layout() {
  const loc = useLocation()
  const title = TITLES.find(([r]) => r.test(loc.pathname))?.[1] ?? ''
  return (
    <div className="min-h-screen md:pl-60">
      {/* Sidebar (desktop) */}
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-ink md:flex">
        <div className="flex h-14 items-center border-b border-line px-4"><Logo /></div>
        <div className="px-3 pt-4">
          <div className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-orange-600 text-[10px] font-bold text-black">RG</span>
            <div className="min-w-0 text-sm"><div className="truncate font-medium">Rehman General Store</div><div className="text-xs text-muted">Demo shop</div></div>
          </div>
        </div>
        <nav className="mt-4 flex flex-col gap-0.5 px-3">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition ${isActive ? 'bg-white/[0.08] text-white' : 'text-muted hover:bg-white/[0.04] hover:text-white'}`}>
              <Icon d={n.icon} />{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-line p-4 text-xs leading-relaxed text-muted">
          All names and numbers are fictional. AI understands, code checks and saves, every entry can be undone.
        </div>
      </aside>

      {/* Top bar */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-ink/80 px-4 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <span className="md:hidden"><Logo /></span>
          <span className="hidden text-sm text-muted md:inline">Rehman General Store</span>
          <span className="hidden text-line-strong md:inline">/</span>
          <span className="hidden text-sm font-medium md:inline">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <DemoBadge />
          {loc.pathname !== '/entry' && (
            <Link to="/entry" className="hidden h-8 items-center gap-1.5 rounded-md bg-[#ededed] px-3 text-sm font-medium text-black hover:bg-white sm:inline-flex">
              <Icon d={NAV[1].icon} className="h-4 w-4" />New entry
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-12">
        <Outlet />
      </main>
      <Toaster />

      {/* Bottom tabs (phone) */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {NAV.slice(0, 3).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}
            className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-xs font-medium ${isActive ? 'text-white' : 'text-muted'}`}>
            <Icon d={n.icon} className="h-5 w-5" />{n.short}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/customers/:id/statement" element={<StatementPage />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/entry" element={<Entry />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/customers/:id" element={<CustomerLedger />} />
        <Route path="/p/:id" element={<ProposalPage />} />
        <Route path="/audit" element={<Audit />} />
        <Route path="/export" element={<ExportPage />} />
        <Route path="*" element={<p>Page not found. <Link className="underline" to="/">Go home</Link></p>} />
      </Route>
    </Routes>
  )
}
