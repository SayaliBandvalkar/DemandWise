import React from 'react';
import { Inbox, Loader2, ShieldAlert } from 'lucide-react';

/** Extract a readable message from an unknown thrown value. */
export const errorMessage = (e: unknown, fallback = 'Something went wrong') =>
  e instanceof Error && e.message ? e.message : fallback;

/** Window event fired whenever the active dataset is replaced (upload / regenerate). */
export const DATASET_CHANGED_EVENT = 'demandwise:dataset-changed';
export const notifyDatasetChanged = () => window.dispatchEvent(new Event(DATASET_CHANGED_EVENT));

export const LoadingBlock: React.FC<{ message?: string; className?: string }> = ({
  message = 'Loading…',
  className = 'py-16',
}) => (
  <div className={`flex items-center justify-center text-slate-400 text-xs space-x-2 ${className}`}>
    <Loader2 className="w-4 h-4 animate-spin text-cyan" />
    <span>{message}</span>
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onRetry?: () => void; onDismiss?: () => void }> = ({
  message,
  onRetry,
  onDismiss,
}) => (
  <div
    role="alert"
    className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center justify-between gap-4"
  >
    <span className="flex items-center space-x-2 min-w-0">
      <ShieldAlert className="w-4 h-4 shrink-0" />
      <span className="break-words">{message}</span>
    </span>
    <span className="flex items-center space-x-3 shrink-0">
      {onRetry && (
        <button onClick={onRetry} className="underline font-bold hover:text-rose-300">
          Retry
        </button>
      )}
      {onDismiss && (
        <button onClick={onDismiss} aria-label="Dismiss" className="hover:text-rose-300">
          ✕
        </button>
      )}
    </span>
  </div>
);

export const EmptyState: React.FC<{ title: string; hint?: string }> = ({ title, hint }) => (
  <div className="py-10 text-center text-xs text-slate-400 space-y-1">
    <Inbox className="w-6 h-6 mx-auto text-slate-500 mb-2" />
    <p>{title}</p>
    {hint && <p className="font-mono text-slate-500">{hint}</p>}
  </div>
);
