import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Mirrors the server rules so users get instant feedback (the server remains the authority).
// Login deliberately has no length rule: older accounts may have shorter passwords.
function validate(isLogin, form) {
  const errors = {};
  if (!isLogin && !form.name.trim()) errors.name = 'Enter your name';
  if (!EMAIL_RE.test(form.email.trim())) errors.email = 'Enter a valid email address';
  if (!form.password) errors.password = 'Enter your password';
  else if (!isLogin && form.password.length < 8) errors.password = 'Use at least 8 characters';
  return errors;
}

export default function Auth({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const errors = validate(isLogin, form);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    try {
      if (isLogin) await login(form.email.trim(), form.password);
      else await register(form.name.trim(), form.email.trim(), form.password);
      navigate('/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const fieldProps = (name) => ({
    name,
    value: form[name],
    onChange: set,
    'aria-invalid': fieldErrors[name] ? 'true' : undefined,
    'aria-describedby': fieldErrors[name] ? `${name}-error` : undefined,
  });
  const FieldError = ({ name }) =>
    fieldErrors[name] ? <span id={`${name}-error`} className="field-error">{fieldErrors[name]}</span> : null;

  return (
    <main className="auth-page">
      <section className="auth-aside" aria-hidden="true">
        <strong className="brand-lg">TaskFlow</strong>
        <h2>Keep every task moving.</h2>
        <ul>
          <li>Plan work on a simple three-column board</li>
          <li>Drag cards forward as you make progress</li>
          <li>See what is overdue at a glance</li>
        </ul>
      </section>

      <div className="auth-wrap">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h1><span className="auth-mobile-brand">TaskFlow</span>{isLogin ? 'Welcome back' : 'Create your account'}</h1>
          <p className="muted">{isLogin ? 'Sign in to see your board.' : 'Start organising your work in a minute.'}</p>

          {error && <div className="alert" role="alert">{error}</div>}

          {!isLogin && (
            <label>
              Name
              <input {...fieldProps('name')} autoComplete="name" maxLength={60} />
              <FieldError name="name" />
            </label>
          )}
          <label>
            Email
            <input {...fieldProps('email')} type="email" autoComplete="email" inputMode="email" />
            <FieldError name="email" />
          </label>
          <label>
            Password
            <span className="password-field">
              <input
                {...fieldProps('password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
              />
              <button type="button" className="btn small ghost" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}>
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </span>
            {!isLogin && !fieldErrors.password && <span className="hint">At least 8 characters.</span>}
            <FieldError name="password" />
          </label>

          <button className="btn primary block" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
          </button>

          <p className="muted small center">
            {isLogin ? 'New here? ' : 'Already registered? '}
            <Link to={isLogin ? '/register' : '/login'}>{isLogin ? 'Create an account' : 'Sign in'}</Link>
          </p>
        </form>
      </div>
    </main>
  );
}
