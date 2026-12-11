import React, { useState } from 'react';
import { Loader2, LogIn } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';

export const Login: React.FC = () => {
  const { signIn, notice } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(username, password);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/fetch|network/i.test(msg) ? 'Cannot reach the DemandWise server. Is the backend running?' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo size={40} />
        </div>

        <form
          className="card p-6 sm:p-8 rounded-2xl space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div>
            <h1 className="text-2xl text-fg">Sign in</h1>
            <p className="text-sm text-muted mt-1">Demand forecasting and stock planning</p>
          </div>

          {(notice || error) && (
            <div
              role="alert"
              className={`p-3 rounded-lg text-sm border ${
                error ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              }`}
            >
              {error ?? notice}
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-fg-soft">Username</span>
            <input
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1.5 w-full bg-surface-2 border border-line rounded-lg px-3 py-2.5 text-sm text-fg focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-fg-soft">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full bg-surface-2 border border-line rounded-lg px-3 py-2.5 text-sm text-fg focus:outline-none focus:border-accent"
            />
          </label>

          <button
            type="submit"
            disabled={busy || !username || !password}
            className="w-full py-2.5 rounded-xl btn-gloss font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            Sign in
          </button>
        </form>

        <p className="text-center text-xs text-muted">No account yet? Ask your administrator to add you.</p>
      </div>
    </div>
  );
};
