import { NavLink, Outlet, Route, Routes, Link } from 'react-router-dom'
import { DemoBadge } from './components/ui'
import { Dashboard } from './pages/Dashboard'
import { Customers } from './pages/Customers'
import { CustomerLedger } from './pages/CustomerLedger'
import { Entry } from './pages/Entry'
import { ProposalPage } from './pages/ProposalPage'
import { StatementPage } from './pages/Statement'
import { Audit } from './pages/Audit'

const NAV = [
  { to: '/', label: 'Home', ur: 'Ghar', icon: '🏠' },
  { to: '/entry', label: 'Bolo', ur: 'Entry', icon: '🎙️' },
  { to: '/customers', label: 'Customers', ur: 'Gahak', icon: '👥' },
  { to: '/audit', label: 'Audit', ur: 'Tareekh', icon: '🧾' },
]

function Layout() {
  return (
    <div className="min-h-screen pb-24 sm:pb-8">
      <header className="no-print sticky top-0 z-40 bg-emerald-800 text-white shadow">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            <div>
              <div className="text-lg font-extrabold leading-none">UdhaarOS</div>
              <div className="text-xs text-emerald-100">udhaar ka hisaab, ek voice note mein</div>
            </div>
          </Link>
          <nav className="hidden gap-1 sm:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? 'bg-white/20' : 'hover:bg-white/10'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <DemoBadge />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-5">
        <Outlet />
      </main>
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-stone-200 bg-white sm:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}
            className={({ isActive }) => `flex flex-col items-center py-2 text-xs font-semibold ${isActive ? 'text-emerald-800' : 'text-stone-500'}`}>
            <span className="text-xl">{n.icon}</span>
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
