import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// A small picture of the board, 16 half hours wide. Each booking is [first slot, slots, is it yours].
const PICTURE_SLOTS = 16;
const PICTURE = [
  [[1, 5], [10, 6]],
  [[0, 4], [4, 5, true], [12, 4]],
  [[6, 4], [13, 3]],
];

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
      <div className="auth-intro">
        <span className="brand">EnvBook</span>
        <h1>Know who has the test server before you deploy to it.</h1>
        <div className="auth-picture" aria-hidden="true">
          {PICTURE.map((bookings, row) => (
            <div key={row} className="track">
              {bookings.map(([first, slots, isMine]) => (
                <div
                  key={first}
                  className={isMine ? 'card card-mine' : 'card'}
                  style={{
                    left: `${(first / PICTURE_SLOTS) * 100}%`,
                    width: `${(slots / PICTURE_SLOTS) * 100}%`,
                    '--slots': slots,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      {isRegister && !inviteToken ? (
        <div className="auth-form">
          <h2>You need an invite</h2>
          <p>Ask an admin of your team for an invite link, and open it to create your account.</p>
          <p className="quiet">Already have an account? <Link to="/login">Log in</Link></p>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <h2>{isRegister ? 'Create your account' : 'Log in'}</h2>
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
