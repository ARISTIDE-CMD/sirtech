import { useEffect, useMemo, useState } from 'react'
import DashboardOverview from '../components/analyst'
import FinancialOverview from '../components/payment'
import LearnerManagement from '../components/dashboard'
import GradesProgressEntry from '../components/notesStudents'
import EduManageLogin from '../components/login'
import TrainingManagement from '../components/trainings'
import { authService } from './services'

const SidebarIcon = ({ name }) => {
  switch (name) {
    case 'dashboard':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z" />
        </svg>
      )
    case 'students':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M16 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM8 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-3.314 0-6 2.239-6 5h7m1 0h12c0-2.761-2.686-5-6-5H10Z" />
        </svg>
      )
    case 'payment':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 7h18v10H3z" />
          <path d="M3 11h18M7 15h3" />
        </svg>
      )
    case 'notes':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M7 3h10l4 4v14H7z" />
          <path d="M13 3v5h5M10 13h8M10 17h8" />
        </svg>
      )
    case 'trainings':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3 2 8l10 5 10-5-10-5Z" />
          <path d="m2 12 10 5 10-5M2 16l10 5 10-5" />
        </svg>
      )
    case 'logout':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M10 4H5v16h5" />
          <path d="M14 16l4-4-4-4M8 12h10" />
        </svg>
      )
    case 'collapse':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="m15 18-6-6 6-6" />
        </svg>
      )
    case 'expand':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="m9 18 6-6-6-6" />
        </svg>
      )
    default:
      return null
  }
}

const sections = [
  {
    id: 'dashboard',
    label: 'Tableau de bord',
    description: 'Resume analytique',
    component: DashboardOverview,
    icon: 'dashboard',
  },
  {
    id: 'payment',
    label: 'Paiements',
    description: 'Finances',
    component: FinancialOverview,
    icon: 'payment',
  },
  {
    id: 'analyst',
    label: 'Analyse',
    description: 'Etudiants',
    component: LearnerManagement,
    icon: 'students',
  },
  {
    id: 'notes',
    label: 'Notes',
    description: 'Suivi scolaire',
    component: GradesProgressEntry,
    icon: 'notes',
  },
  {
    id: 'trainings',
    label: 'Formations',
    description: 'CRUD formations',
    component: TrainingManagement,
    icon: 'trainings',
  },
]

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isSessionLoading, setIsSessionLoading] = useState(true)
  const [activeSectionId, setActiveSectionId] = useState('dashboard')
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  const activeSection = useMemo(
    () => sections.find((section) => section.id === activeSectionId) ?? sections[0],
    [activeSectionId],
  )

  const ActiveComponent = activeSection.component

  useEffect(() => {
    let isMounted = true

    const bootstrapSession = async () => {
      try {
        const session = await authService.getSession()
        if (isMounted) {
          setIsAuthenticated(Boolean(session))
        }
      } finally {
        if (isMounted) {
          setIsSessionLoading(false)
        }
      }
    }

    bootstrapSession()

    const subscription = authService.onAuthStateChange((session) => {
      if (!isMounted) return
      setIsAuthenticated(Boolean(session))
    })

    return () => {
      isMounted = false
      subscription?.unsubscribe()
    }
  }, [])

  const handleLogin = async ({ email, password } = {}) => {
    await authService.signInWithPassword({ email, password })
    setActiveSectionId('dashboard')
  }

  const handleLogout = async () => {
    await authService.signOut()
  }

  if (isSessionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-700">
        <div className="w-64 rounded-xl bg-white p-6 shadow-sm">
          <div className="h-4 w-28 rounded bg-slate-200 animate-pulse mb-3" />
          <div className="h-4 w-full rounded bg-slate-200 animate-pulse" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <EduManageLogin onLogin={handleLogin} />
  }

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${isSidebarCollapsed ? 'is-collapsed' : ''}`}>
        <div className="admin-brand">
          <button
            type="button"
            className="admin-sidebar__toggle"
            onClick={() => setIsSidebarCollapsed((value) => !value)}
            aria-label={isSidebarCollapsed ? 'Etendre la sidebar' : 'Reduire la sidebar'}
          >
            <span className="admin-sidebar__toggle-icon">
              <SidebarIcon name={isSidebarCollapsed ? 'expand' : 'collapse'} />
            </span>
          </button>
          <p className="admin-brand__eyebrow">Administration</p>
          <h1 className="admin-brand__title">SIR-TECH</h1>
        </div>

        <nav className="admin-nav" aria-label="Navigation admin">
          {sections.map((section) => {
            const isActive = section.id === activeSection.id

            return (
              <button
                key={section.id}
                type="button"
                className={`admin-nav__item ${isActive ? 'is-active' : ''}`}
                onClick={() => setActiveSectionId(section.id)}
                aria-label={section.label}
                title={section.label}
              >
                <span className="admin-nav__icon" aria-hidden="true">
                  <SidebarIcon name={section.icon} />
                </span>
                <span className="admin-nav__text">
                  <span className="admin-nav__label">{section.label}</span>
                  <span className="admin-nav__description">{section.description}</span>
                </span>
              </button>
            )
          })}
        </nav>

        <div className="admin-sidebar__footer">
          <button type="button" className="admin-logout" onClick={handleLogout}>
            <span className="admin-nav__icon" aria-hidden="true">
              <SidebarIcon name="logout" />
            </span>
            <span className="admin-nav__text">
              <span className="admin-nav__label">Se deconnecter</span>
            </span>
          </button>
        </div>
      </aside>

      <main className="admin-content" aria-label="Contenu admin">
        <div className="embedded-view">
          <ActiveComponent />
        </div>
      </main>
    </div>
  )
}

export default App
