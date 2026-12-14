import React, { useState } from 'react';
import { Check, Eye, EyeOff, Layers, Loader2, LogIn, PackageCheck, ShieldCheck, TrendingUp, UserPlus } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';

const INPUT =
  'mt-1.5 w-full bg-surface-2 border border-line rounded-lg px-3 py-2.5 text-sm text-fg focus:outline-none focus:border-accent';
const MIN_PASSWORD = 8;
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

type Mode = 'signin' | 'signup';

const FEATURES = [
  { icon: TrendingUp, title: 'Forecast demand', text: 'For every product, store and region.' },
  { icon: Layers, title: 'Numbers that add up', text: 'Store forecasts always match the total.' },
  { icon: PackageCheck, title: 'Smarter stock', text: 'Fewer empty shelves, less money tied up.' },
  { icon: ShieldCheck, title: 'Every action recorded', text: 'A tamper-proof audit trail.' },
];

// Monthly demand shape for the decorative chart (heights in %).
const BARS = [52, 44, 61, 58, 70, 66, 74, 63, 69, 78, 72, 88];

/** Dark sage brand panel shown beside the form on larger screens. */
const BrandPanel: React.FC = () => (
  <aside className="hidden lg:flex flex-col justify-between bg-nav text-nav-fg p-10 xl:p-14 relative overflow-hidden">
    {/* soft solid circles for depth (no gradients) */}
    <span className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-nav-accent/10" />
    <span className="absolute -bottom-32 -left-20 w-80 h-80 rounded-full bg-nav-muted/10" />

    <div className="relative rise-in">
      <Logo size={40} variant="onDark" />
    </div>

    <div className="relative space-y-8">
      <div className="rise-in" style={{ animationDelay: '80ms' }}>
        <h2 className="font-serif text-4xl xl:text-[44px] leading-tight text-nav-fg">
          Plan stock with <span className="italic text-nav-accent">confidence</span>.
        </h2>
        <p className="mt-3 text-nav-muted max-w-md leading-relaxed">
          DemandWise forecasts what will sell, makes every level add up, and tells you how much stock to keep.
        </p>
      </div>

      {/* decorative demand chart */}
      <div
        className="rounded-2xl bg-white/5 border border-white/10 p-5 rise-in"
        style={{ animationDelay: '160ms' }}
        aria-hidden="true"
      >
        <div className="flex items-center gap-2 text-xs text-nav-muted mb-4">
          <TrendingUp className="w-3.5 h-3.5 text-nav-accent" />
          <span>Demand, month by month</span>
        </div>
        <div className="h-28 flex items-end gap-2">
          {BARS.map((h, i) => (
            <span
              key={i}
              className={`grow-y flex-1 rounded-t-md ${i === BARS.length - 1 ? 'bg-nav-accent' : 'bg-nav-muted/40'}`}
              style={{ height: `${h}%`, animationDelay: `${300 + i * 60}ms` }}
            />
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-x-6 gap-y-5">
        {FEATURES.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex gap-3 rise-in" style={{ animationDelay: `${240 + i * 70}ms` }}>
            <span className="w-9 h-9 rounded-xl bg-nav-accent/15 text-nav-accent flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-nav-fg">{title}</span>
              <span className="block text-xs text-nav-muted mt-0.5 leading-relaxed">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>

    <p className="relative text-xs text-nav-muted/80">Hierarchical forecasting · Inventory intelligence</p>
  </aside>
);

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
    <div className="min-h-screen bg-bg grid lg:grid-cols-[1.05fr_1fr]">
      <BrandPanel />

      <main className="flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-6 rise-in">
          {/* On phones and tablets the brand panel is hidden: show the logo and tagline here */}
          <div className="lg:hidden text-center space-y-2">
            <div className="flex justify-center">
              <Logo size={40} />
            </div>
            <p className="text-sm text-muted">Plan stock with confidence.</p>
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
      </main>
    </div>
  );
};
