import { Navigate, Route, Routes } from 'react-router-dom';
import { Header } from './components/Header.jsx';
import { DemoNote } from './components/DemoNote.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { IS_DEMO } from './demo.js';
import { AccountPage } from './pages/AccountPage.jsx';
import { ActivityPage } from './pages/ActivityPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { BoardPage } from './pages/BoardPage.jsx';
import { DemoPage } from './pages/DemoPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { PeoplePage } from './pages/PeoplePage.jsx';
import { ServersPage } from './pages/ServersPage.jsx';
import { UsagePage } from './pages/UsagePage.jsx';

export function App() {
  const { user, isLoading, loadError, reload } = useAuth();

  if (isLoading) return <p className="page-message">Loading…</p>;
  if (loadError) {
    return (
      <div className="page-message">
        <p role="alert">{loadError}</p>
        <button type="button" className="button" onClick={reload}>Try again</button>
      </div>
    );
  }

  if (!user && IS_DEMO) {
    return (
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // The keys make React start with an empty form when switching between the two.
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
        <Route path="*" element={<AuthPage key="login" mode="login" />} />
      </Routes>
    );
  }

  return (
    <>
      <Header />
      {IS_DEMO && <DemoNote />}
      <main>
        <Routes>
          <Route path="/" element={<BoardPage />} />
          <Route path="/usage" element={<UsagePage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/account" element={<AccountPage />} />
          {/* Hiding the pages is only for convenience. The API checks the role itself. */}
          {user.role === 'admin' && <Route path="/servers" element={<ServersPage />} />}
          {user.role === 'admin' && <Route path="/people" element={<PeoplePage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
