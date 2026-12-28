import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, Lock, LogIn, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { Logo } from '../components/Logo';

const INPUT =
  'mt-1.5 w-full bg-surface-2 border border-line rounded-xl pl-10 pr-3 py-2.5 text-sm text-fg transition-shadow focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15';
/** Icon shown inside the left edge of an input. */
const FIELD_ICON = 'pointer-events-none absolute left-3.5 top-1/2 mt-[3px] -translate-y-1/2 w-4 h-4 text-subtle';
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
  // The site owner can turn sign-up off (DEMANDWISE_ALLOW_SIGNUP=false); then only Sign in shows.
  const [signUpAllowed, setSignUpAllowed] = useState(true);

  useEffect(() => {
    api
      .signInOptions()
      .then((o) => {
        setSignUpAllowed(o.sign_up);
        if (!o.sign_up) setMode('signin');
      })
      .catch(() => {}); // an older server without the option: keep both tabs
  }, []);

  // Paint the whole window green while this page shows, so pulling past the edges on a phone never shows cream.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.backgroundColor;
    root.style.backgroundColor = 'rgb(var(--nav))';
    return () => {
      root.style.backgroundColor = before;
    };
  }, []);

  const isSignUp = signUpAllowed && mode === 'signup';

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
      if (/fetch|network|API Error \[50[234]\]/i.test(msg))
        setError('Cannot reach the DemandWise server. Is the backend running?');
      else if (!isSignUp && /wrong username or password/i.test(msg)) {
        setError(
          signUpAllowed
            ? 'Wrong username or password. New here? Create an account below.'
            : 'Wrong username or password.',
        );
      } else setError(msg.replace(/^API Error \[\d+\]:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-nav flex">
      <main className="flex-1 relative overflow-hidden flex items-center justify-center p-4 sm:p-8">
        {/* soft solid shapes behind the card (no gradients) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-36 -left-36 w-[26rem] h-[26rem] rounded-full bg-nav-accent/10"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-44 -right-40 w-[30rem] h-[30rem] rounded-full bg-nav-muted/[0.08]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[16%] right-[17%] w-3.5 h-3.5 rounded-full bg-nav-accent/45"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[19%] left-[19%] w-2.5 h-2.5 rounded-full bg-nav-accent/35"
        />
        <div className="relative w-full max-w-md space-y-6 rise-in">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <Logo size={40} variant="onDark" />
            </div>
            <p className="text-sm text-nav-muted">Plan stock with confidence.</p>
          </div>

          <form
            className="card p-6 sm:p-8 rounded-3xl space-y-5 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.55)]"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {/* Sign in / Create account switch */}
            {signUpAllowed && (
              <div role="tablist" className="relative grid grid-cols-2 p-1 rounded-xl bg-surface-2 border border-line">
                <span
                  aria-hidden="true"
                  className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg btn-gloss transition-transform duration-300 ease-out ${
                    isSignUp ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                {(['signin', 'signup'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => switchMode(m)}
                    className={`relative z-10 py-2 rounded-lg text-sm font-medium transition-colors duration-300 ${
                      mode === m ? 'text-white' : 'text-fg-soft hover:text-fg'
                    }`}
                  >
                    {m === 'signin' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>
            )}

            <div key={mode} className="rise-in">
              <h1 className="text-2xl text-fg">{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
              <p className="text-sm text-muted mt-1">
                {isSignUp ? 'Pick a username and password to start planning.' : 'Demand forecasting and stock planning'}
              </p>
            </div>

            {(notice || error) && (
              <div
                role="alert"
                className={`p-3 rounded-lg text-sm border ${
                  error
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}
              >
                {error ?? notice}
              </div>
            )}

            <label className="block">
              <span className="text-xs font-medium text-fg-soft">Username</span>
              <span className="relative block">
                <User className={FIELD_ICON} />
                <input
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  placeholder={isSignUp ? 'e.g. akash' : 'your username'}
                  className={INPUT}
                />
              </span>
            </label>

            {isSignUp && (
              <label className="block">
                <span className="text-xs font-medium text-fg-soft">
                  Full name <span className="text-subtle font-normal">(optional)</span>
                </span>
                <span className="relative block">
                  <UserPlus className={FIELD_ICON} />
                  <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
                </span>
              </label>
            )}

            <label className="block">
              <span className="text-xs font-medium text-fg-soft">Password</span>
              <div className="relative">
                <Lock className={FIELD_ICON} />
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
                <span className="relative block">
                  <Lock className={FIELD_ICON} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className={INPUT}
                  />
                </span>
                {confirm && confirm !== password && (
                  <span className="mt-1 text-[11px] text-amber-400 block">The passwords do not match yet.</span>
                )}
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className="group w-full py-3 rounded-xl btn-gloss font-semibold text-sm flex items-center justify-center gap-2 transition-transform hover:-translate-y-px active:translate-y-0 disabled:opacity-50"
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

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-subtle">
              <ShieldCheck className="w-3.5 h-3.5" />
              Passwords are stored only as secure hashes, never in plain text.
            </p>
          </form>

          <p className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-xs text-nav-muted">
            {!signUpAllowed ? (
              'Need an account? Ask the person who runs this site.'
            ) : isSignUp ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="text-nav-accent font-medium hover:underline"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to DemandWise?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-nav-accent font-medium hover:underline"
                >
                  Create an account
                </button>
              </>
            )}
          </p>
        </div>
      </main>
    </div>
  );
};
