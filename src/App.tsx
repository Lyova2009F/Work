import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthGate, type ActiveSessionState } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkerWorkspace } from './components/WorkerWorkspace';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<ActiveSessionState | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSession(null);
      }
    });
    return unsubscribe;
  }, []);

  const handleSwitchCode = () => {
    setSession(null);
  };

  return (
    <ErrorBoundary>
      {!authReady || !user || !session ? (
        <AuthGate user={user} authReady={authReady} onUnlock={setSession} />
      ) : session.role === 'admin' ? (
        <AdminDashboard onSwitchCode={handleSwitchCode} />
      ) : (
        <WorkerWorkspace
          workerId={session.workerId || ''}
          workerName={session.workerName || 'Сотрудник'}
          onSwitchCode={handleSwitchCode}
        />
      )}
    </ErrorBoundary>
  );
}
