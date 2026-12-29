import { useState } from 'react';
import { Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { fieldErrorsFrom } from '../services/api.js';
import Input from '../components/ui/Input.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import Alert from '../components/ui/Alert.jsx';
import GoogleSignIn from '../components/auth/GoogleSignIn.jsx';
import { useAuthSubmission } from '../hooks/useGoogleAuth.js';

export default function LoginPage() {
  useDocumentTitle('Sign in');
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const [values, setValues] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const flow = useAuthSubmission('login', redirectTo);
  const submitting = Boolean(flow.pending);

  if (isAuthenticated) return <Navigate to={redirectTo} replace />;

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  function validate() {
    const errors = {};
    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';
    if (!values.password) errors.password = 'Password is required.';
    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    if (!flow.begin('password')) return;
    try {
      await login({ email: values.email.trim(), password: values.password });
      navigate(redirectTo, { replace: true });
    } catch (error) {
      const details = fieldErrorsFrom(error);
      if (Object.keys(details).length) setFieldErrors(details);
      setFormError(error.message);
      flow.finish();
    }
  }

  return (
    <div className="motion-enter auth-fields">
      <div className="mb-7">
        <p className="studio-label">Workspace access</p>
        <h1>Welcome back</h1>
        <p className="mt-1.5 text-sm text-ink-500">Sign in to continue to your workspace.</p>
      </div>

      <GoogleSignIn flow={flow} />
      <form onSubmit={handleSubmit} noValidate aria-busy={submitting} className="space-y-4">
        {formError && !flow.googleMessage && flow.pending !== 'google' ? <Alert tone="error">{formError}</Alert> : null}

        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={values.email}
          onChange={handleChange}
          error={fieldErrors.email}
          disabled={submitting}
        />

        <PasswordField
          autoComplete="current-password"
          placeholder="••••••••"
          value={values.password}
          onChange={handleChange}
          error={fieldErrors.password}
          disabled={submitting}
        />

        <Button type="submit" loading={flow.pending === 'password'} disabled={submitting} className="auth-submit" size="md">
          {flow.pending === 'password' ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        Don&apos;t have an account?{' '}
        <Link to="/register" state={location.state} className="font-semibold text-ember-700 hover:text-ember-800">
          Create one
        </Link>
      </p>
    </div>
  );
}
