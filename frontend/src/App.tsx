import { NavLink, Outlet, Route, Routes, Link } from 'react-router-dom'
import { DemoBadge } from './components/ui'
import { Toaster } from './components/toast'
import { Dashboard } from './pages/Dashboard'
import { Customers } from './pages/Customers'
import { CustomerLedger } from './pages/CustomerLedger'
import { Entry } from './pages/Entry'
import { ProposalPage } from './pages/ProposalPage'
import { StatementPage } from './pages/Statement'
import { Audit } from './pages/Audit'

const NAV = [
  { to: '/', label: 'Home', icon: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { to: '/entry', label: 'Bolo', icon: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0m6 6v3' },
  { to: '/customers', label: 'Customers', icon: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m6.5-9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 19v-1a4 4 0 0 0-3-3.87M15.5 3.13a3.5 3.5 0 0 1 0 6.74' },
]

function Icon({ d, className = 'h-5 w-5' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400 text-emerald-950">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M7 4h9a2 2 0 0 1 2 2v14H9a2 2 0 0 1-2-2zM10 9h5M10 13h5M10 17h3" /></svg>
      </span>
      <span className="text-lg font-extrabold tracking-tight">UdhaarOS</span>
    </Link>
  )
}

function Layout() {
  return (
    <div className="min-h-screen pb-24 sm:pb-10">
      <header className="no-print sticky top-0 z-40 border-b border-white/10 bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <Logo />
          <nav className="hidden items-center gap-1 sm:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => `rounded-xl px-3.5 py-2 text-sm font-semibold ${isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:text-white'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <DemoBadge />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-5">
        <Outlet />
      </main>
      <Toaster />
      <footer className="no-print mx-auto max-w-3xl px-4 pb-4 text-xs text-white/40">
        Demo shop, all names and numbers are fictional. AI understands, code checks and saves, you can always undo.{' '}
        <Link to="/audit" className="underline hover:text-white/70">Audit log</Link>
      </footer>
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-white/10 bg-zinc-950 pb-[env(safe-area-inset-bottom)] sm:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2.5 text-xs font-semibold ${isActive ? 'text-emerald-300' : 'text-white/55'}`}>
            <Icon d={n.icon} className="h-6 w-6" />
            {n.label}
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
        <Route path="*" element={<p>Page not found. <Link className="underline" to="/">Go home</Link></p>} />
      </Route>
    </Routes>
  )
}
