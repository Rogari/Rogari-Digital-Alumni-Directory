import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isConfigured } from './lib/api'
import { SessionProvider, useSession } from './lib/session'
import { Layout } from './components/Layout'
import { Spinner } from './components/ui'
import { Login } from './pages/Login'
import { Onboarding } from './pages/Onboarding'
import { Home } from './pages/Home'
import { Directory } from './pages/Directory'
import { MemberDetail } from './pages/MemberDetail'
import { MyProfile } from './pages/MyProfile'
import { BoardPage } from './pages/Board'
import { PostDetail } from './pages/PostDetail'
import { PostEditor } from './pages/PostEditor'
import { CalendarPage } from './pages/Calendar'
import { EventDetail } from './pages/EventDetail'
import { EventEditor } from './pages/EventEditor'
import { Groups } from './pages/Groups'
import { GroupDetail } from './pages/GroupDetail'
import { CohortRoom } from './pages/CohortRoom'
import { Admin } from './pages/Admin'
import { Privacy } from './pages/Privacy'
import { InstallPage } from './pages/Install'
import { Terms } from './pages/Terms'
import { FacultyConsent } from './pages/FacultyConsent'
import { UpdateBar } from './components/UpdateBar'
import { Reconsent } from './pages/Reconsent'
import { TERMS_VERSION } from './lib/legal'
import { FacultyDetail, FacultyList } from './pages/Faculty'

function NotConfigured() {
  return (
    <div className="max-w-lg mx-auto p-8">
      <h1 className="font-display text-2xl">설정이 필요해요</h1>
      <p className="text-muted mt-2">VITE_SUPABASE_URL 과 VITE_SUPABASE_ANON_KEY 가 비어 있어요. 저장소의 docs/SETUP.md 를 따라 값을 넣어 주세요.</p>
    </div>
  )
}

function Gate() {
  const { session, member, loading } = useSession()
  if (loading) return <Spinner />
  if (!session) {
    return (
      <Routes>
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/install" element={<InstallPage />} />
        <Route path="/faculty-consent/:token" element={<FacultyConsent />} />
        <Route path="*" element={<Login />} />
      </Routes>
    )
  }
  if (!member || member.status !== 'approved' || !member.consent_at) {
    return (
      <Routes>
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/install" element={<InstallPage />} />
        <Route path="/faculty-consent/:token" element={<FacultyConsent />} />
        <Route path="*" element={<Onboarding key={member?.id ?? 'none'} />} />
      </Routes>
    )
  }
  if (member.consent_version !== TERMS_VERSION) {
    return (
      <Routes>
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/install" element={<InstallPage />} />
        <Route path="/faculty-consent/:token" element={<FacultyConsent />} />
        <Route path="*" element={<Reconsent member={member} />} />
      </Routes>
    )
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="directory" element={<Directory />} />
        <Route path="members/:id" element={<MemberDetail />} />
        <Route path="faculty" element={<FacultyList />} />
        <Route path="faculty/:id" element={<FacultyDetail />} />
        <Route path="me" element={<MyProfile />} />
        <Route path="board" element={<BoardPage />} />
        <Route path="posts/new" element={<PostEditor />} />
        <Route path="posts/:id" element={<PostDetail />} />
        <Route path="posts/:id/edit" element={<PostEditor />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="events/new" element={<EventEditor />} />
        <Route path="events/:id" element={<EventDetail />} />
        <Route path="events/:id/edit" element={<EventEditor />} />
        <Route path="groups" element={<Groups />} />
        <Route path="groups/:id" element={<GroupDetail />} />
        <Route path="cohorts/:n" element={<CohortRoom />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="install" element={<InstallPage />} />
        <Route path="faculty-consent/:token" element={<FacultyConsent />} />
        {member.role === 'admin' && <Route path="admin" element={<Admin />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <SessionProvider>
      <UpdateBar />
      <HashRouter>
        <Gate />
      </HashRouter>
    </SessionProvider>
  )
}
