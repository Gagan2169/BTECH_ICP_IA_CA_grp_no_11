import { useState } from 'react';
<<<<<<< HEAD
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { FieldRow } from '../components/auth/FieldRow';
import { PasswordField } from '../components/auth/PasswordField';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { splitAuthError } from '../lib/authErrors';

const safeRedirect = (value) =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';

export const LoginPage = () => {
  const { signIn, status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === 'authenticated') {
    return <Navigate to={safeRedirect(location.state?.from)} replace />;
  }

  const updateField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
    setFormError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const nextErrors = {};
    if (!form.email.trim()) nextErrors.email = 'Email is required';
    if (!form.password) nextErrors.password = 'Password is required';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      await signIn({ email: form.email.trim(), password: form.password });
      navigate(safeRedirect(location.state?.from), { replace: true });
    } catch (error) {
      const failure = splitAuthError(error);
      setFieldErrors(failure.fieldErrors);
      setFormError(failure.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      description="Enter the owner account that this khata belongs to."
      footer={
        <p>
          No account yet?{' '}
          <Link
            to="/signup"
            className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
          >
            Create one
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <FieldRow
          id="email"
          label="Email"
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          placeholder="owner@shop.test"
          value={form.email}
          error={fieldErrors.email}
          disabled={isSubmitting}
          onChange={(event) => updateField('email', event.target.value)}
        />

        <PasswordField
          id="password"
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={form.password}
          error={fieldErrors.password}
          disabled={isSubmitting}
          onChange={(event) => updateField('password', event.target.value)}
        />

        {formError ? (
          <p
            role="alert"
            className="mt-4 border-l-2 border-scarlet bg-scarlet-soft px-3 py-2 text-[12.5px] leading-relaxed text-scarlet-deep"
          >
            {formError}
          </p>
        ) : null}

        <Button
          type="submit"
          disabled={isSubmitting}
          isLoading={isSubmitting}
          className="mt-5 w-full shadow-plaque active:translate-y-[2px] active:shadow-none"
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
=======
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Panel } from '../components/ui/Panel';
import { useAuth } from '../context/AuthContext';
import { describeApiError } from '../lib/apiError';

export const LoginPage = () => {
  const { isAuthenticated, login, signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/';

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        await signup({ name: name.trim(), email: email.trim(), password });
      } else {
        await login({ email: email.trim(), password });
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError(null);
  };

  return (
    <div className="grid min-h-screen place-items-center bg-paper-soft px-4 py-10 text-ink">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-ink font-display text-[17px] text-paper">
            M
          </span>
          <div>
            <h1 className="font-display text-[22px] leading-tight tracking-[-0.01em] text-ink">
              Munim AI
            </h1>
            <p className="text-[12.5px] text-ink/55">WhatsApp voice khata for shopkeepers</p>
          </div>
        </div>

        <Panel className="p-6">
          <div className="mb-5 flex rounded-full bg-paper-soft p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 rounded-full py-2 text-[13px] font-semibold transition-colors ${
                mode === 'login' ? 'bg-ink text-paper' : 'text-ink/60 hover:text-ink'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 rounded-full py-2 text-[13px] font-semibold transition-colors ${
                mode === 'signup' ? 'bg-ink text-paper' : 'text-ink/60 hover:text-ink'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' ? (
              <div>
                <label htmlFor="owner-name" className="block text-[12px] font-semibold text-ink/75">
                  Shopkeeper / Owner name
                </label>
                <input
                  id="owner-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ramesh Kirana"
                  className="mt-1.5 h-10 w-full rounded-container border border-rule bg-paper px-3 text-[13.5px] text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none"
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="owner-email" className="block text-[12px] font-semibold text-ink/75">
                Email address
              </label>
              <input
                id="owner-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@shop.in"
                className="mt-1.5 h-10 w-full rounded-container border border-rule bg-paper px-3 text-[13.5px] text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-[12px] font-semibold text-ink/75"
              >
                Password
              </label>
              <input
                id="owner-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1.5 h-10 w-full rounded-container border border-rule bg-paper px-3 text-[13.5px] text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-container border border-scarlet/30 bg-scarlet-soft px-3 py-2.5 text-[12.5px] text-scarlet-deep"
              >
                {error}
              </div>
            ) : null}

            <Button type="submit" className="w-full" isLoading={submitting} disabled={submitting}>
              {mode === 'signup' ? 'Create khata account' : 'Sign in to dashboard'}
            </Button>
          </form>
        </Panel>
      </div>
    </div>
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
  );
};

export default LoginPage;
