import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// Login and sign-up are nearly the same form, so one component does both.
export function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const inviteToken = useLocation().hash.slice(1); // an invite link ends in #token
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    setError('');
    setIsSaving(true);
    try {
      await (isRegister ? register({ ...form, inviteToken }) : login(form));
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setIsSaving(false);
    }
  }

  return (
    <main className="auth-page">
      <Link to="/" className="brand">Envault</Link>
      <img className="auth-door" src="/stills/door.webp" alt="" width="900" height="900" />
      {isRegister && !inviteToken ? (
        <div className="auth-form">
          <h1>You need an invite</h1>
          <p>Ask an admin of your team for an invite link, and open it to create your account.</p>
          <p className="quiet">Already have an account? <Link to="/login">Log in</Link></p>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <h1>{isRegister ? 'Create your account' : 'Log in'}</h1>
          {isRegister && (
            <label>
              Name
              <input name="name" value={form.name} onChange={update} autoComplete="name" minLength={2} maxLength={50} required />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" value={form.email} onChange={update} autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={update}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              minLength={isRegister ? 8 : undefined}
              required
            />
            {isRegister && <small>At least 8 characters</small>}
          </label>
          <button className="button" disabled={isSaving}>{isRegister ? 'Create account' : 'Log in'}</button>
          {error && <p className="form-message error" role="alert">{error}</p>}
          <p className="quiet">
            {isRegister ? 'Already have an account? ' : 'New here? '}
            <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Log in' : 'Create an account'}</Link>
          </p>
        </form>
      )}
    </main>
  );
}
