import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthGate, type ActiveSessionState } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkerWorkspace } from './components/WorkerWorkspace';
import './hooks/usePWAInstall';
import { normalizeWorkerGroup } from './types';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<ActiveSessionState | null>(null);
  const [logoutNotice, setLogoutNotice] = useState('');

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

  const handleUnlock = (nextSession: ActiveSessionState) => {
    setLogoutNotice('');
    setSession(nextSession);
  };

  const handleSwitchCode = (notice?: string) => {
    setLogoutNotice(typeof notice === 'string' ? notice : '');
    setSession(null);
  };

  return (
    <ErrorBoundary>
      {!authReady || !user || !session ? (
        <AuthGate
          user={user}
          authReady={authReady}
          notice={logoutNotice}
          onUnlock={handleUnlock}
        />
      ) : session.role === 'admin' ? (
        <AdminDashboard onSwitchCode={() => handleSwitchCode()} />
      ) : (
        <WorkerWorkspace
          workerId={session.workerId || ''}
          workerName={session.workerName || 'Сотрудник'}
          initialWorkerGroup={normalizeWorkerGroup(session.workerGroup)}
          onSwitchCode={handleSwitchCode}
        />
      )}
    </ErrorBoundary>
  );
}
