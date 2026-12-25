import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

// Lets a visitor in at once, so a link to /demo opens the board. App shows it as soon as there is a user.
export function DemoPage() {
  const { enterDemo } = useAuth();
  const [error, setError] = useState('');
  const hasStarted = useRef(false); // in development React runs effects twice, and one guest is enough

  const enter = useCallback(async () => {
    setError('');
    try {
      await enterDemo();
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [enterDemo]);

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    enter();
  }, [enter]);

  if (!error) return <p className="page-message">Opening the demo…</p>;
  return (
    <div className="page-message">
      <p role="alert">{error}</p>
      <button type="button" className="button" onClick={enter}>Try again</button>
    </div>
  );
}
