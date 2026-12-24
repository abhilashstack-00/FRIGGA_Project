import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function Header() {
  const { user, logout } = useAuth();
  return (
    <header className="header">
      <span className="brand">EnvBook</span>
      <nav>
        <NavLink to="/" end>Board</NavLink>
        <NavLink to="/usage">Usage</NavLink>
        <NavLink to="/activity">Activity</NavLink>
        {user.role === 'admin' && <NavLink to="/servers">Servers</NavLink>}
        {user.role === 'admin' && <NavLink to="/people">People</NavLink>}
        <NavLink to="/account">Account</NavLink>
      </nav>
      <span>{user.name}</span>
      <button type="button" className="link-button" onClick={logout}>Log out</button>
    </header>
  );
}
