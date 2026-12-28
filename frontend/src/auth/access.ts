import type { NavTab } from '../components/Sidebar';
/** Which page a workflow step happens on. */
export const STEP_PAGE: Record<string, NavTab> = {
  data: 'data',
  forecast: 'forecast',
  reconcile: 'reconciliation',
  uncertainty: 'uncertainty',
  inventory: 'inventory',
  decision: 'inventory',
};
