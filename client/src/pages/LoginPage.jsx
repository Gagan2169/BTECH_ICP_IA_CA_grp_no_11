import { useState } from 'react';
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
  );
};

export default LoginPage;
