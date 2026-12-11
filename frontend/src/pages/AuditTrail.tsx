import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { AuditLogRecord, AuditVerification } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import { AlertTriangle, CheckCircle2, Download, FileText, Filter, Link2, Loader2, Lock, RefreshCw, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';

const AUDIT_FETCH_LIMIT = 200; // backend maximum

export const AuditTrail: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [selectedLog, setSelectedLog] = useState<AuditLogRecord | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const verifyChain = useCallback(async () => {
    setVerifying(true);
    setVerifyError(null);
    try {
      setVerification(await api.verifyAuditChain());
    } catch (e) {
      setVerifyError(errorMessage(e, 'Verification failed'));
    } finally {
      setVerifying(false);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAuditLogs(AUDIT_FETCH_LIMIT);
      setLogs(res);
    } catch (e) {
      setError(`Failed to load audit logs: ${errorMessage(e)}`);
    } finally {
      setLoading(false);
    }
    verifyChain();
  }, [verifyChain]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Close the details modal with Escape
  useEffect(() => {
    if (!selectedLog) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelectedLog(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedLog]);

  const flaggedIds = new Set((verification?.issues ?? []).map((i) => i.record_id).filter((id): id is number => id !== null));

  const eventTypes = ['ALL', ...Array.from(new Set(logs.map((l) => l.event_type)))];

  const filteredLogs = selectedFilter === 'ALL'
    ? logs
    : logs.filter((l) => l.event_type === selectedFilter);

  const exportToJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredLogs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    const suffix = selectedFilter === 'ALL' ? '' : `_${selectedFilter.toLowerCase()}`;
    downloadAnchor.setAttribute('download', `demandwise_audit_ledger${suffix}_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="card p-6 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium text-fg flex items-center space-x-2">
            <Lock className="w-5 h-5 text-accent" />
            <span>Governance & Audit Ledger</span>
          </h2>
          <p className="text-xs text-muted mt-1">
            Append-only, SHA-256 hash-chained audit log of dataset uploads, model executions, reconciliations, and inventory
            simulations. Each record's hash covers all of its fields and the previous record's hash, so any edit, deletion or
            reordering breaks the chain.
          </p>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <button
            onClick={exportToJson}
            disabled={filteredLogs.length === 0}
            title={selectedFilter === 'ALL' ? 'Export all loaded records' : `Export ${selectedFilter} records`}
            className="px-3.5 py-2 rounded-xl bg-surface-2 border border-line text-fg-soft text-xs font-semibold flex items-center space-x-2 hover:bg-surface-3 transition disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-accent" />
            <span>Export JSON Ledger</span>
          </button>

          <button
            onClick={fetchLogs}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-accent text-on-accent text-xs font-bold flex items-center space-x-1.5 hover:bg-accent/90 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Ledger</span>
          </button>
        </div>
      </div>

      {/* Ledger Stats Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card p-5 rounded-xl flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center text-accent">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <div className="font-serif text-[28px] leading-none text-fg">{logs.length}</div>
            <div className="text-xs text-muted">
              {logs.length >= AUDIT_FETCH_LIMIT ? `Most recent ${AUDIT_FETCH_LIMIT} records` : 'Audit records'}
            </div>
          </div>
        </div>

        <div
          className={`card p-5 rounded-xl flex items-center space-x-4 border ${
            verification ? (verification.valid ? 'border-emerald-500/30' : 'border-rose-500/40') : 'border-transparent'
          }`}
        >
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              verification && !verification.valid ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {verifying ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : verification && !verification.valid ? (
              <ShieldAlert className="w-6 h-6" />
            ) : (
              <ShieldCheck className="w-6 h-6" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-fg flex items-center justify-between gap-2">
              <span>
                {verifying && !verification
                  ? 'Verifying chain…'
                  : verifyError
                  ? 'Verification unavailable'
                  : verification?.valid
                  ? 'Chain Verified'
                  : verification
                  ? 'Tampering Detected'
                  : 'Not verified'}
              </span>
              <button
                onClick={verifyChain}
                disabled={verifying}
                className="text-[11px] font-normal text-accent underline hover:text-accent/80 disabled:opacity-50"
              >
                Re-verify
              </button>
            </div>
            <div className="text-xs text-muted truncate">
              {verifyError
                ? verifyError
                : verification
                ? verification.valid
                  ? `All ${verification.total_records} records intact (${verification.chained_records} chained${
                      verification.legacy_records ? `, ${verification.legacy_records} legacy` : ''
                    })`
                  : `${verification.issues.length}${verification.issues_truncated ? '+' : ''} problem(s) found — see below`
                : 'Recomputes every hash and link'}
            </div>
          </div>
        </div>

        <div className="card p-5 rounded-xl flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm font-bold text-fg">SQLite Persistent</div>
            <div className="text-xs text-muted">artifacts/demandwise_audit.db</div>
          </div>
        </div>
      </div>

      {verification && !verification.valid && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-2" role="alert">
          <div className="font-bold text-rose-300 flex items-center space-x-2">
            <ShieldAlert className="w-4 h-4" />
            <span>Audit chain integrity check failed</span>
          </div>
          <ul className="space-y-1 text-rose-200 font-mono">
            {verification.issues.map((issue, i) => (
              <li key={i}>
                {issue.record_id !== null ? `#${issue.record_id}: ` : ''}
                {issue.problem}
              </li>
            ))}
            {verification.issues_truncated && <li>… further problems not shown</li>}
          </ul>
        </div>
      )}

      {verification && (
        <div className="text-[11px] text-subtle font-mono flex flex-wrap items-center gap-x-3">
          <span className="flex items-center space-x-1">
            <Link2 className="w-3 h-3" />
            <span>Chain head:</span>
          </span>
          <span className="text-fg-soft select-all break-all">{verification.head_hash}</span>
          <span>· verified {verification.verified_at.slice(0, 19).replace('T', ' ')} UTC</span>
          <span className="font-sans">
            · Record this head hash outside the system to also detect a wholesale rewrite of the log.
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex items-center space-x-3 text-xs">
        <span className="text-muted flex items-center space-x-1">
          <Filter className="w-3.5 h-3.5" />
          <span>Filter by Event:</span>
        </span>
        <div className="flex flex-wrap gap-2">
          {eventTypes.map((type) => (
            <button
              key={type}
              onClick={() => setSelectedFilter(type)}
              className={`px-3 py-1.5 rounded-lg font-mono text-xs transition ${
                selectedFilter === type
                  ? 'bg-accent text-on-accent font-bold'
                  : 'bg-surface-2 text-muted hover:text-fg border border-line'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchLogs} />}

      {/* Ledger Table */}
      <div className="card rounded-xl overflow-hidden border border-line">
        {loading && logs.length === 0 && <LoadingBlock message="Loading audit records…" />}
        {!loading && !error && filteredLogs.length === 0 && <EmptyState title="No audit records found." />}
        {filteredLogs.length > 0 && (
        <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <table className="w-full text-left text-xs">
            <thead className="text-muted text-[11px] uppercase tracking-label border-b border-line">
              <tr>
                <th className="p-3.5 font-medium">ID</th>
                <th className="p-3.5 font-medium">Timestamp (UTC)</th>
                <th className="p-3.5 font-medium">Event Type</th>
                <th className="p-3.5 font-medium">Action</th>
                <th className="p-3.5 font-medium">Status</th>
                <th className="p-3.5 font-medium">Actor</th>
                <th className="p-3.5 font-medium">Record Hash (SHA-256)</th>
                <th className="p-3.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredLogs.map((log) => (
                <tr key={log.id} className={`hover:bg-surface-2 ${flaggedIds.has(log.id) ? 'bg-rose-500/10' : ''}`}>
                  <td className="p-3.5 text-muted">#{log.id}</td>
                  <td className="p-3.5 text-fg-soft whitespace-nowrap tabular-nums">{log.timestamp.slice(0, 19).replace('T', ' ')}</td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded bg-surface-2 text-accent border border-accent/20 text-[11px]">
                      {log.event_type}
                    </span>
                  </td>
                  <td className="p-3.5 text-fg">{log.action}</td>
                  <td className="p-3.5">
                    {log.status === 'SUCCESS' ? (
                      <span className="inline-flex items-center space-x-1 text-emerald-400 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>SUCCESS</span>
                      </span>
                    ) : log.status === 'WARNING' ? (
                      <span className="inline-flex items-center space-x-1 text-amber-400 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>WARNING</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1 text-rose-400 text-[11px]">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{log.status || 'ERROR'}</span>
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-muted">{log.actor}</td>
                  <td className="p-3.5 text-muted font-mono text-[11px]">
                    <span className="flex items-center space-x-1.5">
                      <span title={log.record_hash} className="cursor-help text-accent/80 hover:text-accent">
                        {log.record_hash.length > 14 ? `${log.record_hash.slice(0, 14)}…` : log.record_hash}
                      </span>
                      {log.hash_version >= 2 ? (
                        <span title="Hash-chained record" className="text-emerald-400">
                          <Link2 className="w-3 h-3" />
                        </span>
                      ) : (
                        <span
                          title="Legacy record (written before chaining; verified individually)"
                          className="text-[9px] px-1 rounded bg-surface-3 text-fg-soft font-sans"
                        >
                          legacy
                        </span>
                      )}
                      {flaggedIds.has(log.id) && (
                        <span title="Flagged by chain verification" className="text-rose-400">
                          <ShieldAlert className="w-3 h-3" />
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <button
                      onClick={() => setSelectedLog(log)}
                      className="text-accent underline hover:text-accent/80 font-sans text-xs"
                    >
                      View Payload
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Details Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 bg-fg/30 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="card p-6 rounded-xl max-w-2xl w-full space-y-4 border border-accent/30 shadow-2xl">
            <div className="flex justify-between items-center border-b border-line pb-3">
              <h3 className="text-sm font-semibold text-fg flex items-center space-x-2">
                <FileText className="w-4 h-4 text-accent" />
                <span>Audit Record #{selectedLog.id} — Payload Details</span>
              </h3>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-muted hover:text-fg font-mono text-sm"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-muted">
                <span>Timestamp:</span>
                <span className="text-fg font-mono">{selectedLog.timestamp}</span>
              </div>
              <div className="flex justify-between gap-4 text-muted">
                <span className="shrink-0">Record Hash:</span>
                <span className="text-accent font-mono text-[11px] select-all break-all text-right">{selectedLog.record_hash}</span>
              </div>
              <div className="flex justify-between gap-4 text-muted">
                <span className="shrink-0">Previous Hash:</span>
                <span className="text-fg-soft font-mono text-[11px] select-all break-all text-right">
                  {selectedLog.prev_hash ?? '— (legacy record, not chained)'}
                </span>
              </div>
              <div className="flex justify-between gap-4 text-muted">
                <span className="shrink-0">Hash Scheme:</span>
                <span className="text-fg text-right">
                  {selectedLog.hash_version >= 2
                    ? 'v2 · SHA-256 over previous hash + all fields'
                    : 'v1 legacy · truncated SHA-256 of timestamp, event, action & payload'}
                </span>
              </div>
              {flaggedIds.has(selectedLog.id) && (
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300">
                  {verification?.issues
                    .filter((i) => i.record_id === selectedLog.id)
                    .map((i) => i.problem)
                    .join(' · ')}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-mono text-muted mb-1">Parsed JSON Payload:</label>
              <pre className="bg-surface-2 border border-line rounded-xl p-4 text-[11px] font-mono text-emerald-400 overflow-auto max-h-72">
                {JSON.stringify(selectedLog.details, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-xl bg-surface-2 border border-line text-fg text-xs hover:bg-surface-3 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
