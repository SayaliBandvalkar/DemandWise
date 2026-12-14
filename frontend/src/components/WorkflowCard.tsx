import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, RefreshCw } from 'lucide-react';
import { api, WorkflowStep } from '../api/client';
import { STEP_PAGE } from '../auth/access';
import type { NavTab } from './Sidebar';
import { DATASET_CHANGED_EVENT } from './Status';

const HINT: Record<WorkflowStep['key'], string> = {
  data: 'Upload sales data and make sure it passes the checks.',
  forecast: 'Predict demand for the coming days.',
  reconcile: 'Make store and product forecasts add up to the total.',
  uncertainty: 'Confirm the forecast ranges can be trusted.',
  inventory: 'See which reorder policy costs least.',
  decision: 'Approve a policy so it is on record.',
};

/** "5 min ago", "3 h ago", or a date for anything older than a day. */
function ago(ts: string | null): string {
  if (!ts) return '';
  const t = new Date(ts.endsWith('Z') || ts.includes('+') ? ts : `${ts}Z`).getTime();
  const mins = Math.round((Date.now() - t) / 60000);
  if (!Number.isFinite(mins)) return '';
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** The person part of an audit actor such as "riya (User)". */
const who = (actor: string | null) => (actor ? actor.replace(/\s*\(.*\)$/, '') : '');

export const WorkflowCard: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({ onNavigate }) => {
  const [steps, setSteps] = useState<WorkflowStep[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api
      .getWorkflowStatus()
      .then((s) => {
        setSteps(s.steps);
        setError(false);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(DATASET_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, load);
  }, [load]);

  if (error && !steps) return null; // the rest of the overview still works
  if (!steps) return <div className="card rounded-2xl h-40 animate-pulse" />;

  const done = steps.filter((s) => s.done).length;
  const nextIdx = steps.findIndex((s) => !s.done);

  return (
    <section className="card p-5 sm:p-6 rounded-2xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg text-fg">Planning workflow</h2>
          <p className="text-sm text-muted mt-0.5">
            {done === steps.length
              ? 'All steps are done for the current data.'
              : `${done} of ${steps.length} steps done for the current data. Next: ${steps[nextIdx].title.toLowerCase()}.`}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="p-2 rounded-lg btn-soft text-fg-soft disabled:opacity-50"
          aria-label="Refresh workflow"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Progress bar */}
      <div className="mt-4 h-1.5 rounded-full bg-surface-2 overflow-hidden">
        <div className="h-full bg-accent rounded-full grow-x transition-all duration-700" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>

      <ol className="mt-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {steps.map((step, i) => {
          const isNext = i === nextIdx;
          const page = STEP_PAGE[step.key];
          return (
            <li key={step.key}>
              <button
                type="button"
                onClick={() => onNavigate(page)}
                className={`group w-full h-full text-left whitespace-normal rounded-xl border p-4 flex gap-3 lift ${
                  isNext ? 'border-accent/50 bg-accent/5' : 'border-line bg-surface'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                    step.done ? 'bg-emerald-500/15 text-emerald-400' : isNext ? 'btn-gloss' : 'bg-surface-2 text-muted'
                  }`}
                >
                  {step.done ? <Check className="w-4 h-4" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-fg">{step.title}</div>
                  <div className="text-xs text-muted mt-0.5">
                    {step.done && step.last_by ? (
                      <>
                        Done by {who(step.last_by)} · {ago(step.last_at)}
                      </>
                    ) : step.done ? (
                      'Done'
                    ) : (
                      HINT[step.key]
                    )}
                  </div>
                  <div className="mt-2 flex justify-end">
                    <span
                      className={`text-xs font-medium flex items-center gap-1 ${
                        isNext ? 'text-accent' : 'text-fg-soft group-hover:text-accent'
                      }`}
                    >
                      {step.done ? 'Open' : 'Start'}{' '}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
