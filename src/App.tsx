import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/auth'
import { ThemeProvider } from './state/theme'
import { TabBar } from './components/TabBar'
import { QuickAdd } from './components/QuickAdd'
import { Loading } from './components/ui'
import { SignIn } from './screens/SignIn'
import { Home } from './screens/Home'
import { Finance } from './screens/Finance'
import { Workshop } from './screens/Workshop'
import { Merch } from './screens/Merch'
import { More } from './screens/More'

function Shell() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="app">
        <div className="screen">
          <Loading />
        </div>
      </div>
    )
  }

  if (!session) return <SignIn />

  return (
    <div className="app">
      <Routes>
        <Route path="/home" element={<Home />} />
        <Route path="/finance" element={<Finance />} />
        <Route path="/workshop" element={<Workshop />} />
        <Route path="/merch" element={<Merch />} />
        <Route path="/more" element={<More />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
      <QuickAdd />
      <TabBar />
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HashRouter>
          <Shell />
        </HashRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
