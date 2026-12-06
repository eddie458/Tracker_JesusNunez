import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Shell from './components/layout/Shell.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import NotesPage from './pages/NotesPage.jsx';
import TimeOffPage from './pages/TimeOffPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import UserDetailPage from './pages/UserDetailPage.jsx';
import ViewerPage from './pages/ViewerPage.jsx';

function Protected({ children, roles }) {
  return (
    <ProtectedRoute requiredRoles={roles}>
      <Shell>{children}</Shell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route path="/" element={<Protected roles={['admin', 'employee']}><DashboardPage /></Protected>} />
      <Route
        path="/tasks"
        element={<Protected roles={['admin', 'employee']}><TasksPage /></Protected>}
      />
      <Route
        path="/notes"
        element={<Protected roles={['admin', 'employee']}><NotesPage /></Protected>}
      />
      <Route
        path="/time-off"
        element={<Protected roles={['admin', 'employee']}><TimeOffPage /></Protected>}
      />
      <Route
        path="/account"
        element={<Protected roles={['admin', 'employee', 'viewer']}><AccountPage /></Protected>}
      />
      <Route
        path="/users/:id"
        element={<Protected roles={['admin', 'viewer']}><UserDetailPage /></Protected>}
      />
      <Route
        path="/viewer"
        element={<Protected roles={['viewer']}><ViewerPage /></Protected>}
      />
      <Route
        path="/admin"
        element={<Protected roles={['admin']}><AdminPage /></Protected>}
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
