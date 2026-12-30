import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import AuthLayout from './layouts/AuthLayout.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import ProtectedRoute from './components/routing/ProtectedRoute.jsx';
import PageScroll from './components/routing/PageScroll.jsx';
import FullScreenLoader from './components/ui/FullScreenLoader.jsx';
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

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="themes" element={<DashboardPage />} />
          </Route>

          <Route
            path="/projects/:projectId"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<ProjectPage />} />
          </Route>
          <Route
            path="/presentations/:presentationId"
            element={<ProtectedRoute><PresentationWorkspacePage /></ProtectedRoute>}
          />
        </Routes>
      </Suspense>
    </AppearanceProvider>
  );
}
