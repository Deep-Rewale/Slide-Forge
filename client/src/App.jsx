import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import AuthLayout from './layouts/AuthLayout.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import ProtectedRoute from './components/routing/ProtectedRoute.jsx';
import PageScroll from './components/routing/PageScroll.jsx';
import FullScreenLoader from './components/ui/FullScreenLoader.jsx';
import WorkspacePending, { PresentationPending } from './components/routing/WorkspacePending.jsx';
import { AppearanceProvider } from './components/ui/Appearance.jsx';

// Route-level code splitting: each page ships as its own chunk.
const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const ProjectPage = lazy(() => import('./pages/ProjectPage.jsx'));
const PresentationWorkspacePage = lazy(() => import('./pages/PresentationWorkspacePage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

export default function App() {
  return (
    <AppearanceProvider>
      <PageScroll />
      <Suspense fallback={<FullScreenLoader label="Loading page…" />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="*" element={<NotFoundPage />} />

          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute pending={<WorkspacePending label="Checking your session…" />}>
            <AppLayout />
          </ProtectedRoute>}>
            <Route path="/dashboard" element={<Suspense fallback={<WorkspacePending label="Loading dashboard…" />}>
              <DashboardPage />
            </Suspense>} />
            <Route path="/dashboard/themes" element={<Suspense fallback={<WorkspacePending label="Loading theme gallery…" />}>
              <DashboardPage />
            </Suspense>} />
            <Route path="/projects/:projectId" element={<Suspense fallback={<WorkspacePending label="Loading Source Studio…" />}>
              <ProjectPage />
            </Suspense>} />
          </Route>
          <Route
            path="/presentations/:presentationId"
            element={<ProtectedRoute pending={<WorkspacePending label="Checking your session…" />}>
              <Suspense fallback={<PresentationPending />}><PresentationWorkspacePage /></Suspense>
            </ProtectedRoute>}
          />
        </Routes>
      </Suspense>
    </AppearanceProvider>
  );
}
