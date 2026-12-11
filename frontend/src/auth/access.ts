import type { NavTab } from '../components/Sidebar';
import type { SessionUser } from './session';

/**
 * Every signed-in user sees every planning page. The Users page is for
 * administrators only; the backend answers 404 to anyone else, so hiding it here
 * is a convenience, not the security.
 */
const PAGE_PERMISSION: Partial<Record<NavTab, string>> = {
  users: 'users:manage',
};

export function canSeePage(user: SessionUser | null, tab: NavTab): boolean {
  if (!user) return false;
  const needed = PAGE_PERMISSION[tab];
  return !needed || user.permissions.includes(needed);
}

/** Which page a workflow step happens on. */
export const STEP_PAGE: Record<string, NavTab> = {
  data: 'data',
  forecast: 'forecast',
  reconcile: 'reconciliation',
  uncertainty: 'uncertainty',
  inventory: 'inventory',
  decision: 'inventory',
};
