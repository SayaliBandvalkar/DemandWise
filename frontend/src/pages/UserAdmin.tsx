import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Loader2, LogOut, Pencil, Search, Trash2, UserPlus, X } from 'lucide-react';
import { api, Account, AccountRole } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { useToast } from '../components/Toast';

const INPUT =
  'w-full bg-surface-2 border border-line rounded-lg px-3 py-2 text-sm text-fg focus:outline-none focus:border-accent';
const MIN_PASSWORD = 8;
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

/** Why the form cannot be sent yet, in plain words (null when it is fine). */
function problem(username: string, password: string, passwordRequired: boolean): string | null {
  if (!USERNAME_RE.test(username)) {
    return 'The username needs 3–32 characters: lowercase letters, digits, dot, dash or underscore.';
  }
  if (passwordRequired && !password) return 'Enter a password.';
  if (password && password.length < MIN_PASSWORD) {
    return `The password is too short: ${password.length} of ${MIN_PASSWORD} characters.`;
  }
  return null;
}

/** Live hint under a password field: how many characters are still needed. */
const PasswordHint: React.FC<{ password: string; optional?: boolean }> = ({ password, optional }) => {
  if (!password) {
    return <span className="text-[11px] text-muted">{optional ? 'Optional' : `At least ${MIN_PASSWORD} characters`}</span>;
  }
  if (password.length < MIN_PASSWORD) {
    return (
      <span className="text-[11px] text-amber-400">
        {password.length} of {MIN_PASSWORD} characters: add {MIN_PASSWORD - password.length} more
      </span>
    );
  }
  return (
    <span className="text-[11px] text-emerald-400 flex items-center gap-1">
      <Check className="w-3 h-3" /> Long enough
    </span>
  );
};

/** Password input with a show/hide button, so the admin can check what they typed. */
const PasswordInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({
  value,
  onChange,
  placeholder,
}) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative mt-1">
      <input
        className={`${INPUT} pr-10`}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="new-password"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 px-3 text-subtle hover:text-fg"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};

function when(ts: string | null): string {
  if (!ts) return 'Never';
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? ts : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const RoleBadge: React.FC<{ role: AccountRole; label: string }> = ({ role, label }) => (
  <span
    className={`px-2 py-0.5 rounded-full text-[11px] border ${
      role === 'admin' ? 'border-accent/40 text-accent' : 'border-line text-fg-soft'
    }`}
  >
    {label}
  </span>
);

/** Add a user. */
const AddUserForm: React.FC<{ onAdded: (a: Account) => void }> = ({ onAdded }) => {
  const toast = useToast();
  const [added, setAdded] = useState<Account | null>(null);
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AccountRole>('user');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdded(null);
    const issue = problem(username.trim().toLowerCase(), password, true);
    if (issue) {
      setError(issue);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.createUser({ username: username.trim().toLowerCase(), name: name.trim(), password, role });
      onAdded(created);
      setAdded(created);
      toast(`Added ${created.name}. Username: ${created.username}`);
      setUsername('');
      setName('');
      setPassword('');
      setRole('user');
    } catch (err) {
      setError(errorMessage(err, 'Could not add the user'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card p-5 sm:p-6 rounded-xl space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-fg">
        <UserPlus className="w-4 h-4 text-accent" /> Add a user
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="block">
          <span className="text-xs text-fg-soft">Username</span>
          <input
            className={`${INPUT} mt-1`}
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
            placeholder="What they type to sign in"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className="text-xs text-fg-soft">Full name</span>
          <input className={`${INPUT} mt-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Shown in the app" />
        </label>
        <label className="block">
          <span className="text-xs text-fg-soft">Password</span>
          <PasswordInput
            value={password}
            onChange={(v) => {
              setPassword(v);
              setError(null);
            }}
            placeholder={`At least ${MIN_PASSWORD} characters`}
          />
          <div className="mt-1">
            <PasswordHint password={password} />
          </div>
        </label>
        <label className="block">
          <span className="text-xs text-fg-soft">Role</span>
          <select className={`${INPUT} mt-1`} value={role} onChange={(e) => setRole(e.target.value as AccountRole)}>
            <option value="user">User</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
      </div>
      {error && <p className="text-sm text-rose-400">{error}</p>}
      {added && (
        <div role="status" className="p-3 rounded-lg text-sm border bg-emerald-500/10 border-emerald-500/30 text-fg-soft flex items-start gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Added <span className="font-semibold text-fg">{added.name}</span>. They sign in with username{' '}
            <span className="font-mono font-semibold text-fg">{added.username}</span> and the password you just set.
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">Users can use every page. Only administrators see this admin panel.</p>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 rounded-lg btn-gloss text-sm font-medium flex items-center gap-2 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          Add user
        </button>
      </div>
    </form>
  );
};

/** One user, with inline edit and delete. */
const UserRow: React.FC<{
  account: Account;
  isMe: boolean;
  onChanged: (previousUsername: string, a: Account) => void;
  onDeleted: (username: string) => void;
}> = ({ account, isMe, onChanged, onDeleted }) => {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newUsername, setNewUsername] = useState(account.username);
  const [name, setName] = useState(account.name);
  const [role, setRole] = useState<AccountRole>(account.role);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = () => {
    setEditing(false);
    setNewUsername(account.username);
    setName(account.name);
    setRole(account.role);
    setPassword('');
    setError(null);
  };

  const save = async () => {
    const issue = problem(newUsername, password, false) ?? (name.trim() ? null : 'Enter a full name.');
    if (issue) {
      setError(issue);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body: { username?: string; name?: string; role?: AccountRole; password?: string } = {};
      if (newUsername !== account.username) body.username = newUsername;
      if (name.trim() !== account.name) body.name = name.trim();
      if (role !== account.role) body.role = role;
      if (password) body.password = password;
      onChanged(account.username, Object.keys(body).length ? await api.updateUser(account.username, body) : account);
      setEditing(false);
      setPassword('');
      if (Object.keys(body).length) toast(`Saved changes to ${name.trim() || account.username}.`);
    } catch (err) {
      setError(errorMessage(err, 'Could not save the changes'));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.signOutUser(account.username);
      toast(`Signed out ${account.username}. They must sign in again.`, 'info');
    } catch (err) {
      setError(errorMessage(err, 'Could not sign the user out'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(account.username);
      toast(`Deleted ${account.username}.`, 'info');
      onDeleted(account.username);
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the user'));
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <li className="py-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-9 h-9 rounded-full bg-accent/15 text-accent flex items-center justify-center text-sm font-semibold shrink-0">
          {(account.name || account.username).charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-fg">{account.name}</span>
            <RoleBadge role={account.role} label={account.role_label} />
            {isMe && <span className="text-[11px] text-muted">(you)</span>}
          </div>
          <div className="text-xs text-muted mt-0.5">
            Username <span className="font-mono font-semibold text-fg-soft">{account.username}</span> · Last sign-in {when(account.last_login_at)}
          </div>
        </div>

        {!editing && !confirmDelete && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setEditing(true)}
              className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit
            </button>
            {!isMe && (
              <button
                onClick={signOut}
                disabled={busy}
                title="End all of this user's sessions"
                className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign out
              </button>
            )}
            {!isMe && (
              <button
                onClick={() => setConfirmDelete(true)}
                className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium text-rose-400 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            )}
          </div>
        )}

        {confirmDelete && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-fg-soft">Delete {account.username}?</span>
            <button
              onClick={remove}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 font-medium disabled:opacity-50"
            >
              {busy ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button onClick={() => setConfirmDelete(false)} className="px-3 py-1.5 rounded-lg btn-soft font-medium">
              Cancel
            </button>
          </div>
        )}
      </div>

      {editing && (
        <div className="rounded-xl border border-line p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs text-fg-soft">Username</span>
            <input
              className={`${INPUT} mt-1`}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-xs text-fg-soft">Full name</span>
            <input className={`${INPUT} mt-1`} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-xs text-fg-soft">Role</span>
            <select
              className={`${INPUT} mt-1 disabled:opacity-60`}
              value={role}
              disabled={isMe}
              title={isMe ? 'You cannot remove your own administrator role' : undefined}
              onChange={(e) => setRole(e.target.value as AccountRole)}
            >
              <option value="user">User</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-fg-soft flex items-center gap-1">
              <KeyRound className="w-3 h-3" /> New password
            </span>
            <PasswordInput value={password} onChange={setPassword} placeholder="Leave empty to keep it" />
            <div className="mt-1">
              <PasswordHint password={password} optional />
            </div>
          </label>
          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">A new username, password or role signs the user out everywhere.</p>
            <div className="flex gap-2">
              <button onClick={cancel} className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium flex items-center gap-1.5">
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
              <button
                onClick={save}
                disabled={busy}
                className="px-3 py-1.5 rounded-lg btn-gloss text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
              </button>
            </div>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-rose-400">{error}</p>}
    </li>
  );
};

/** The user list and add form. `embedded` drops the page padding, for use inside the admin panel. */
export const UserAdmin: React.FC<{ embedded?: boolean }> = ({ embedded }) => {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = accounts?.filter((a) => !q || `${a.username} ${a.name} ${a.role_label}`.toLowerCase().includes(q));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAccounts(await api.listUsers());
    } catch (e) {
      setError(errorMessage(e, 'Could not load the users'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changed = (previousUsername: string, a: Account) => {
    // Changing your own login ends this session; reloading takes you to sign-in.
    if (previousUsername === user?.username) load();
    setAccounts((prev) => prev?.map((x) => (x.username === previousUsername ? a : x)) ?? null);
  };

  return (
    <div className={embedded ? 'space-y-6' : 'p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto'}>
      <AddUserForm onAdded={(a) => setAccounts((prev) => [...(prev ?? []), a])} />

      <div className="card p-5 sm:p-6 rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-fg">
            People who can sign in
            {accounts && <span className="ml-2 text-xs font-normal text-muted">{accounts.length} total</span>}
          </div>
          {accounts && accounts.length > 3 && (
            <label className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search users"
                className="w-full bg-surface-2 border border-line rounded-xl pl-9 pr-3 py-2 text-sm text-fg focus:outline-none focus:border-accent"
              />
            </label>
          )}
        </div>
        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} onRetry={load} />
          </div>
        )}
        {!accounts && !error && <LoadingBlock />}
        {shown && shown.length === 0 && <p className="py-6 text-center text-sm text-muted">No user matches “{query}”.</p>}
        {shown && (
          <ul className="mt-2 divide-y divide-line">
            {shown.map((a) => (
              <UserRow
                key={a.username}
                account={a}
                isMe={a.username === user?.username}
                onChanged={changed}
                onDeleted={(u) => setAccounts((prev) => prev?.filter((x) => x.username !== u) ?? null)}
              />
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs text-muted">
        Passwords are stored only as secure hashes, so nobody (not even an administrator) can read them. If someone forgets
        theirs, set a new one with Edit.
      </p>
    </div>
  );
};
