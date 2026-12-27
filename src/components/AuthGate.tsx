import { useEffect, useState, type FormEvent } from 'react';
import { signInAnonymously, signInWithPopup, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowRight, Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  ADMIN_ACCESS_CODE,
  DEFAULT_COMMISSION_PERCENT,
  hashAccessCode,
  normalizeWorkerGroup,
  type RoleMode,
  type WorkerGroup,
} from '../types';
import { BrandMark } from './BrandMark';

export interface ActiveSessionState {
  role: RoleMode;
  workerId?: string;
  workerName?: string;
  workerGroup?: WorkerGroup;
}

interface AuthGateProps {
  user: User | null;
  authReady: boolean;
  notice?: string;
  onUnlock: (session: ActiveSessionState) => void;
}

export function AuthGate({ user, authReady, notice = '', onUnlock }: AuthGateProps) {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [anonBlocked, setAnonBlocked] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authReady || user) return;
    let cancelled = false;

    signInAnonymously(auth).catch((err: unknown) => {
      if (cancelled) return;
      const errCode = (err as { code?: string })?.code ?? '';
      if (
        errCode.includes('operation-not-allowed') ||
        errCode.includes('admin-restricted-operation')
      ) {
        setAnonBlocked(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const ensureSessionUser = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    try {
      const cred = await signInAnonymously(auth);
      setAnonBlocked(false);
      return cred.user;
    } catch (err: unknown) {
      const errCode = (err as { code?: string })?.code ?? '';
      if (
        errCode.includes('operation-not-allowed') ||
        errCode.includes('admin-restricted-operation')
      ) {
        setAnonBlocked(true);
        setError(
          'Для входа без аккаунта включите «Anonymous» в Firebase Console (Authentication → Sign-in method) или воспользуйтесь кнопкой резервного входа ниже.'
        );
      } else {
        setError('Не удалось установить защищённое соединение. Попробуйте ещё раз.');
      }
      return null;
    }
  };

  const handleFallbackGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAnonBlocked(false);
    } catch {
      setError('Окно входа закрыто. Повторите попытку.');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (trimmed.length < 2) {
      setError('Введите персональный код доступа.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const activeUser = await ensureSessionUser();
      if (!activeUser) {
        setLoading(false);
        return;
      }

      if (trimmed === ADMIN_ACCESS_CODE) {
        const passcodeHash = await hashAccessCode(trimmed);
        try {
          const adminRef = doc(db, 'admins', activeUser.uid);
          const adminDoc = await getDoc(adminRef);
          if (!adminDoc.exists()) {
            await setDoc(adminRef, {
              uid: activeUser.uid,
              email: (activeUser.email || 'admin@flashbak.local').slice(0, 200),
              passcodeHash,
              createdAt: serverTimestamp(),
            });
          }

          const settingsRef = doc(db, 'settings', 'commission');
          const settingsDoc = await getDoc(settingsRef);
          if (!settingsDoc.exists()) {
            await setDoc(settingsRef, {
              defaultPercent: DEFAULT_COMMISSION_PERCENT,
              currency: 'AMD',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'admins / settings');
        }

        onUnlock({ role: 'admin' });
        return;
      }

      const codeHash = await hashAccessCode(trimmed);
      let grantSnap;
      try {
        grantSnap = await getDoc(doc(db, 'accessGrants', codeHash));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `accessGrants/${codeHash}`);
      }

      if (!grantSnap.exists()) {
        setError('Неверный код доступа. Уточните персональный код у администратора FLASHBAK.');
        setLoading(false);
        return;
      }

      const grantData = grantSnap.data() as {
        workerId: string;
        workerName: string;
        workerGroup?: string;
        active: boolean;
      };

      if (!grantData.active) {
        setError('Доступ по данному коду временно приостановлен.');
        setLoading(false);
        return;
      }

      const workerGroup = normalizeWorkerGroup(grantData.workerGroup);

      try {
        await setDoc(doc(db, 'workerSessions', activeUser.uid), {
          uid: activeUser.uid,
          workerId: grantData.workerId,
          workerName: grantData.workerName,
          workerGroup,
          codeHash,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workerSessions/${activeUser.uid}`);
      }

      onUnlock({
        role: 'worker',
        workerId: grantData.workerId,
        workerName: grantData.workerName,
        workerGroup,
      });
    } finally {
      setLoading(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-flashbak-portal flex items-center justify-center p-6">
        <div className="w-full max-w-[420px] bg-white/95 backdrop-blur-md border border-white/80 rounded-2xl p-8 space-y-5 animate-pulse shadow-[0_28px_70px_-15px_rgba(15,23,42,0.16)]">
          <div className="h-10 bg-[#E2E8F0] rounded-lg w-40" />
          <div className="h-4 bg-[#F1F5F9] rounded w-3/4" />
          <div className="h-12 bg-[#F1F5F9] rounded-xl w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-flashbak-portal flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between bg-white/80 backdrop-blur-md border border-white/70 rounded-2xl px-5 py-3 shadow-sm">
        <BrandMark subtitle="Корпоративный портал" size="sm" />
        <span className="text-xs font-medium text-[#475569] hidden sm:inline">
          Внутренняя рабочая среда
        </span>
      </div>

      <div className="w-full max-w-[420px] mx-auto my-8 bg-white/92 backdrop-blur-xl border border-white rounded-2xl p-7 sm:p-9 shadow-[0_32px_80px_-16px_rgba(15,23,42,0.24)] space-y-7">
        <div className="space-y-3">
          <BrandMark size="lg" />
          <div className="pt-2 space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
              Вход в рабочий кабинет
            </h1>
            <p className="text-sm text-[#475569]">
              Введите персональный код сотрудника или код руководителя.
            </p>
          </div>
        </div>

        <form onSubmit={handleCodeSubmit} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="access-code-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#334155]"
            >
              <Lock className="w-3.5 h-3.5 text-[#64748B]" />
              Код доступа
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="access-code-input"
                type={showCode ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="••••"
                className="w-full pl-10 pr-11 py-3 text-base font-mono tracking-widest tabular-nums bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] transition-colors"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'Скрыть код' : 'Показать код'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A] transition-colors"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {(error || notice) && (
            <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl leading-relaxed">
              {error || notice}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || code.trim().length === 0}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <span>{loading ? 'Проверка доступа...' : 'Продолжить'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        {anonBlocked && !user && (
          <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
            <p className="text-xs text-[#475569] leading-relaxed">
              Если анонимный вход ещё не включён в настройках Firebase, вы можете временно авторизоваться через Google:
            </p>
            <button
              type="button"
              onClick={handleFallbackGoogleSignIn}
              disabled={loading}
              className="w-full py-2.5 px-4 text-xs font-semibold text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-xl transition-colors"
            >
              Резервный вход через Google
            </button>
          </div>
        )}
      </div>

      <footer className="max-w-6xl w-full mx-auto flex justify-center">
        <span className="px-4 py-1.5 rounded-xl bg-white/80 backdrop-blur-md border border-white/70 text-xs font-medium text-[#1E293B] shadow-sm">
          FLASHBAK · Внутренняя система управления заявками
        </span>
      </footer>
    </div>
  );
}
