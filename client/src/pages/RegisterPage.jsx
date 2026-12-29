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

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const flow = useAuthSubmission('register', redirectTo);
  const submitting = Boolean(flow.pending);

  if (isAuthenticated) return <Navigate to={redirectTo} replace />;

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  function validate() {
    const errors = {};
    if (values.name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';
    if (values.password.length < 8) errors.password = 'Password must be at least 8 characters.';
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
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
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
        <p className="studio-label">Set up your studio</p>
        <h1>Create your account</h1>
        <p className="mt-1.5 text-sm text-ink-500">Start turning files into presentations.</p>
      </div>

      <GoogleSignIn flow={flow} />
      <form onSubmit={handleSubmit} noValidate aria-busy={submitting} className="space-y-4">
        {formError && !flow.googleMessage && flow.pending !== 'google' ? <Alert tone="error">{formError}</Alert> : null}

        <Input
          label="Name"
          type="text"
          name="name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          value={values.name}
          onChange={handleChange}
          error={fieldErrors.name}
          disabled={submitting}
        />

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
          autoComplete="new-password"
          placeholder="At least 8 characters"
          hint="Use at least 8 characters."
          value={values.password}
          onChange={handleChange}
          error={fieldErrors.password}
          disabled={submitting}
        />

        <Button type="submit" loading={flow.pending === 'password'} disabled={submitting} className="auth-submit" size="md">
          {flow.pending === 'password' ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className="font-semibold text-ember-700 hover:text-ember-800">
          Sign in
        </Link>
      </p>
    </div>
  );
}
