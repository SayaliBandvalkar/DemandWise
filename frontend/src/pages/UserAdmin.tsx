import React, { useCallback, useEffect, useState } from 'react';
import { Check, KeyRound, Loader2, Pencil, Trash2, UserPlus, X } from 'lucide-react';
import { api, Account, AccountRole } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';

const INPUT =
  'w-full bg-surface-2 border border-line rounded-lg px-3 py-2 text-sm text-fg focus:outline-none focus:border-accent';
const MIN_PASSWORD = 8;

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
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AccountRole>('user');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await api.createUser({ username: username.trim().toLowerCase(), name: name.trim(), password, role });
      onAdded(created);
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
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. riya"
            autoComplete="off"
            required
          />
        </label>
        <label className="block">
          <span className="text-xs text-fg-soft">Full name</span>
          <input className={`${INPUT} mt-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riya Shah" />
        </label>
        <label className="block">
          <span className="text-xs text-fg-soft">Password</span>
          <input
            className={`${INPUT} mt-1`}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`At least ${MIN_PASSWORD} characters`}
            autoComplete="new-password"
            required
          />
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">Users can use every page. Only administrators see this Users page.</p>
        <button
          type="submit"
          disabled={busy || username.trim().length < 3 || password.length < MIN_PASSWORD}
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
  onChanged: (a: Account) => void;
  onDeleted: (username: string) => void;
}> = ({ account, isMe, onChanged, onDeleted }) => {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(account.name);
  const [role, setRole] = useState<AccountRole>(account.role);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = () => {
    setEditing(false);
    setName(account.name);
    setRole(account.role);
    setPassword('');
    setError(null);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body: { name?: string; role?: AccountRole; password?: string } = {};
      if (name.trim() !== account.name) body.name = name.trim();
      if (role !== account.role) body.role = role;
      if (password) body.password = password;
      onChanged(Object.keys(body).length ? await api.updateUser(account.username, body) : account);
      setEditing(false);
      setPassword('');
    } catch (err) {
      setError(errorMessage(err, 'Could not save the changes'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(account.username);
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
            <span className="font-mono">{account.username}</span> · Last sign-in {when(account.last_login_at)}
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
        <div className="rounded-xl border border-line p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            <input
              className={`${INPUT} mt-1`}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave empty to keep it"
              autoComplete="new-password"
            />
          </label>
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">A new password or role signs the user out everywhere.</p>
            <div className="flex gap-2">
              <button onClick={cancel} className="px-3 py-1.5 rounded-lg btn-soft text-xs font-medium flex items-center gap-1.5">
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
              <button
                onClick={save}
                disabled={busy || !name.trim() || (password.length > 0 && password.length < MIN_PASSWORD)}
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

export const UserAdmin: React.FC = () => {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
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

  const changed = (a: Account) => {
    // A new password for yourself ends this session; reloading takes you to sign-in.
    if (a.username === user?.username) load();
    setAccounts((prev) => prev?.map((x) => (x.username === a.username ? a : x)) ?? null);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <AddUserForm onAdded={(a) => setAccounts((prev) => [...(prev ?? []), a])} />

      <div className="card p-5 sm:p-6 rounded-xl">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-fg">People who can sign in</div>
          {accounts && <span className="text-xs text-muted">{accounts.length} total</span>}
        </div>
        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} onRetry={load} />
          </div>
        )}
        {!accounts && !error && <LoadingBlock />}
        {accounts && (
          <ul className="mt-2 divide-y divide-line">
            {accounts.map((a) => (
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
