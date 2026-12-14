import React, { useState } from 'react';
import { Check, Eye, EyeOff, Loader2, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';

const INPUT =
  'mt-1.5 w-full bg-surface-2 border border-line rounded-lg px-3 py-2.5 text-sm text-fg focus:outline-none focus:border-accent';
const MIN_PASSWORD = 8;
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

type Mode = 'signin' | 'signup';

export const Login: React.FC = () => {
  const { signIn, signUp, notice } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignUp = mode === 'signup';

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword('');
    setConfirm('');
  };

  /** Plain-words reason the sign-up form cannot be sent yet. */
  const signUpProblem = (): string | null => {
    if (!USERNAME_RE.test(username)) {
      return 'Choose a username of 3–32 characters: lowercase letters, digits, dot, dash or underscore.';
    }
    if (password.length < MIN_PASSWORD) {
      return `The password is too short: ${password.length} of ${MIN_PASSWORD} characters.`;
    }
    if (password !== confirm) return 'The two passwords do not match.';
    return null;
  };

  const submit = async () => {
    setError(null);
    if (!username || !password) {
      setError('Enter your username and password.');
      return;
    }
    if (isSignUp) {
      const issue = signUpProblem();
      if (issue) {
        setError(issue);
        return;
      }
    }
    setBusy(true);
    try {
      if (isSignUp) await signUp(username, name.trim(), password);
      else await signIn(username, password);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/fetch|network/i.test(msg)) setError('Cannot reach the DemandWise server. Is the backend running?');
      else if (!isSignUp && /wrong username or password/i.test(msg)) {
        setError('Wrong username or password. New here? Create an account below.');
      } else setError(msg.replace(/^API Error \[\d+\]:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6 rise-in">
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
          {/* Sign in / Create account switch */}
          <div role="tablist" className="grid grid-cols-2 p-1 rounded-xl bg-surface-2 border border-line">
            {(['signin', 'signup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`py-2 rounded-lg text-sm font-medium transition-all ${
                  mode === m ? 'btn-gloss' : 'text-fg-soft hover:text-fg'
                }`}
              >
                {m === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          <div>
            <h1 className="text-2xl text-fg">{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
            <p className="text-sm text-muted mt-1">
              {isSignUp ? 'Pick a username and password to start planning.' : 'Demand forecasting and stock planning'}
            </p>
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
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
              placeholder={isSignUp ? 'e.g. akash' : undefined}
              className={INPUT}
            />
          </label>

          {isSignUp && (
            <label className="block">
              <span className="text-xs font-medium text-fg-soft">
                Full name <span className="text-subtle font-normal">(optional)</span>
              </span>
              <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
            </label>
          )}

          <label className="block">
            <span className="text-xs font-medium text-fg-soft">Password</span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${INPUT} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-0 top-1.5 bottom-0 px-3 text-subtle hover:text-fg"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {isSignUp && (
              <span
                className={`mt-1 text-[11px] flex items-center gap-1 ${
                  !password ? 'text-muted' : password.length < MIN_PASSWORD ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {!password ? (
                  `At least ${MIN_PASSWORD} characters`
                ) : password.length < MIN_PASSWORD ? (
                  `${password.length} of ${MIN_PASSWORD} characters: add ${MIN_PASSWORD - password.length} more`
                ) : (
                  <>
                    <Check className="w-3 h-3" /> Long enough
                  </>
                )}
              </span>
            )}
          </label>

          {isSignUp && (
            <label className="block">
              <span className="text-xs font-medium text-fg-soft">Confirm password</span>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={INPUT}
              />
              {confirm && confirm !== password && (
                <span className="mt-1 text-[11px] text-amber-400 block">The passwords do not match yet.</span>
              )}
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl btn-gloss font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isSignUp ? (
              <UserPlus className="w-4 h-4" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            {isSignUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-xs text-muted">
          {isSignUp ? (
            <>
              Already have an account?{' '}
              <button type="button" onClick={() => switchMode('signin')} className="text-accent font-medium hover:underline">
                Sign in
              </button>
            </>
          ) : (
            <>
              New to DemandWise?{' '}
              <button type="button" onClick={() => switchMode('signup')} className="text-accent font-medium hover:underline">
                Create an account
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
};
