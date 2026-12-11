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

const NAV = [
  { to: '/', label: 'Home', icon: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { to: '/entry', label: 'Bolo', icon: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0m6 6v3' },
  { to: '/customers', label: 'Customers', icon: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m6.5-9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 19v-1a4 4 0 0 0-3-3.87M15.5 3.13a3.5 3.5 0 0 1 0 6.74' },
  { to: '/audit', label: 'Audit', icon: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4' },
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
    <Link to="/" className="group flex items-center gap-2.5">
      <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-teal-500 shadow-[0_0_30px_-4px_rgb(45_212_191/0.7)] transition group-hover:rotate-6">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-emerald-950" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round"><path d="M7 4h9a2 2 0 0 1 2 2v14H9a2 2 0 0 1-2-2zM10 9h5M10 13h5M10 17h3" /></svg>
      </span>
      <span>
        <span className="block text-lg font-extrabold leading-none tracking-tight">Udhaar<span className="gradient-text">OS</span></span>
        <span className="hidden text-[11px] text-white/50 sm:block">udhaar ka hisaab, ek voice note mein</span>
      </span>
    </Link>
  )
}

function Layout() {
  const loc = useLocation()
  return (
    <div className="min-h-screen overflow-x-clip pb-28 sm:pb-10">
      <header className="no-print sticky top-0 z-40 px-3 pt-3">
        <div className="glass mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
          <Logo />
          <nav className="hidden items-center gap-1 rounded-2xl bg-black/20 p-1 ring-1 ring-white/5 sm:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => `flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${isActive ? 'bg-white/10 text-white shadow-inner' : 'text-white/55 hover:text-white'}`}>
                <Icon d={n.icon} className="h-4 w-4" />
                {n.label}
              </NavLink>
            ))}
          </nav>
          <DemoBadge />
        </div>
      </header>
      <main key={loc.pathname} className="mx-auto max-w-6xl animate-rise px-4 py-6">
        <Outlet />
      </main>
      <Toaster />
      <footer className="no-print mx-auto hidden max-w-6xl px-4 text-xs text-white/35 sm:block">
        Powered by Amazon Bedrock and Amazon S3 · AI proposes, the owner approves, code calculates · all names and numbers are fictional
      </footer>
      <nav className="no-print fixed inset-x-3 bottom-3 z-40 grid grid-cols-4 rounded-2xl bg-zinc-900/80 p-1.5 ring-1 ring-white/10 backdrop-blur-xl sm:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition ${isActive ? 'bg-white/10 text-emerald-300' : 'text-white/50'}`}>
            <Icon d={n.icon} />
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
