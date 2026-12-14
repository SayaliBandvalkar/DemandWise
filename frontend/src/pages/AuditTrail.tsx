import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { AuditLogRecord, AuditVerification } from '../types';
import { EmptyState, ErrorBanner, LoadingBlock, errorMessage } from '../components/Status';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { KpiCard } from '../components/KpiCard';

const AUDIT_FETCH_LIMIT = 200; // backend maximum
const PAGE_SIZE = 25;

/** The person in an actor such as "riya (User)"; system actors stay as they are. */
const who = (actor: string) => actor.replace(/\s*\(.*\)$/, '');
const isPerson = (actor: string) => !!actor && actor !== 'anonymous' && !/engine|system/i.test(actor);

export const AuditTrail: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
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

  const q = query.trim().toLowerCase();
  const filteredLogs = logs
    .filter((l) => selectedFilter === 'ALL' || l.event_type === selectedFilter)
    .filter((l) => !q || `${l.action} ${l.actor} ${l.event_type} ${l.id}`.toLowerCase().includes(q));
  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = filteredLogs.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  // Summary figures for the loaded records
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = logs.filter((l) => l.timestamp.startsWith(today)).length;
  const warningCount = logs.filter((l) => l.status !== 'SUCCESS').length;
  const people = new Set(logs.map((l) => l.actor).filter(isPerson).map(who)).size;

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

  const eventLabel = (t: string) => (t === 'ALL' ? 'All' : t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' '));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Records"
          value={logs.length}
          numeric={logs.length}
          format={(n) => Math.round(n).toLocaleString('en-IN')}
          delta={`Latest ${AUDIT_FETCH_LIMIT} loaded`}
          icon={<Activity className="w-4 h-4" />}
        />
        <KpiCard
          label="Today"
          value={todayCount}
          numeric={todayCount}
          format={(n) => Math.round(n).toString()}
          delta="Actions recorded today"
          icon={<CalendarDays className="w-4 h-4" />}
        />
        <KpiCard
          label="Warnings"
          value={warningCount}
          numeric={warningCount}
          format={(n) => Math.round(n).toString()}
          delta={warningCount ? 'e.g. failed sign-ins' : 'Nothing went wrong'}
          deltaType={warningCount ? 'negative' : 'positive'}
          icon={<AlertTriangle className="w-4 h-4" />}
          onClick={warningCount ? () => { setQuery('fail'); setSelectedFilter('ALL'); setPage(0); } : undefined}
          actionLabel="Show them"
        />
        <KpiCard
          label="People"
          value={people}
          numeric={people}
          format={(n) => Math.round(n).toString()}
          delta="Different users in the log"
          icon={<Users className="w-4 h-4" />}
        />
      </div>

      {/* Toolbar: filters + actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by event">
          {eventTypes.map((type) => (
            <button
              key={type}
              onClick={() => {
                setSelectedFilter(type);
                setPage(0);
              }}
              aria-pressed={selectedFilter === type}
              className={`px-3 py-1.5 rounded-lg text-xs transition ${
                selectedFilter === type ? 'btn-gloss font-semibold' : 'btn-soft text-fg-soft hover:text-fg'
              }`}
            >
              {eventLabel(type)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 md:shrink-0">
          <label className="relative flex-1 min-w-[160px] md:flex-none">
            <Search className="w-3.5 h-3.5 text-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search records"
              aria-label="Search records"
              className="w-full md:w-52 bg-surface border border-line rounded-xl pl-8 pr-3 py-2 text-xs text-fg focus:outline-none focus:border-accent"
            />
          </label>
          <button
            onClick={exportToJson}
            disabled={filteredLogs.length === 0}
            title={selectedFilter === 'ALL' ? 'Export all loaded records as JSON' : `Export ${eventLabel(selectedFilter)} records as JSON`}
            className="px-3.5 py-2 rounded-xl btn-soft text-fg-soft text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-accent" />
            <span>Export</span>
          </button>
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl btn-gloss text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Integrity status */}
      <div
        className={`card p-5 rounded-xl flex items-center gap-4 ${
          verification && !verification.valid ? '!border-rose-500/40' : ''
        }`}
      >
        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
            verification && !verification.valid ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'
          }`}
        >
          {verifying ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : verification && !verification.valid ? (
            <ShieldAlert className="w-5 h-5" />
          ) : (
            <ShieldCheck className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-fg">
            {verifying && !verification
              ? 'Checking the log…'
              : verifyError
              ? 'Check unavailable'
              : verification?.valid
              ? 'Log verified — nothing has been altered'
              : verification
              ? 'Tampering detected'
              : 'Not checked yet'}
          </div>
          <div className="text-xs text-muted truncate">
            {verifyError
              ? verifyError
              : verification
              ? verification.valid
                ? `${verification.total_records} records checked`
                : `${verification.issues.length}${verification.issues_truncated ? '+' : ''} problem(s) found`
              : 'Every record is linked to the one before it'}
            {verification && (
              <span className="hidden sm:inline" title={verification.head_hash}>
                {' '}· latest hash <span className="font-mono text-fg-soft">{verification.head_hash.slice(0, 10)}…</span>
              </span>
            )}
          </div>
        </div>
        <button
          onClick={verifyChain}
          disabled={verifying}
          className="px-3 py-1.5 rounded-lg btn-soft text-xs text-fg-soft shrink-0 disabled:opacity-50"
        >
          Check again
        </button>
      </div>

      {verification && !verification.valid && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-1 text-rose-300" role="alert">
          {verification.issues.map((issue, i) => (
            <div key={i}>
              {issue.record_id !== null ? `#${issue.record_id}: ` : ''}
              {issue.problem}
            </div>
          ))}
          {verification.issues_truncated && <div>… further problems not shown</div>}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={fetchLogs} />}

      {/* Records */}
      <div className="card rounded-xl overflow-hidden">
        {loading && logs.length === 0 && <LoadingBlock message="Loading records…" />}
        {!loading && !error && filteredLogs.length === 0 && (
          <EmptyState title={q ? `No records match “${query.trim()}”.` : 'No records yet.'} />
        )}
        {filteredLogs.length > 0 && (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-xs">
              <thead className="text-muted text-[11px] uppercase tracking-label border-b border-line">
                <tr>
                  <th className="p-3.5 font-medium">#</th>
                  <th className="p-3.5 font-medium">Time (UTC)</th>
                  <th className="p-3.5 font-medium">Event</th>
                  <th className="p-3.5 font-medium">What happened</th>
                  <th className="p-3.5 font-medium">Who</th>
                  <th className="p-3.5 font-medium">Status</th>
                  <th className="p-3.5 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pageRows.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className={`cursor-pointer transition-colors hover:bg-surface-2 ${flaggedIds.has(log.id) ? 'bg-rose-500/10' : ''}`}
                  >
                    <td className="p-3.5 text-muted tabular-nums">{log.id}</td>
                    <td className="p-3.5 text-fg-soft whitespace-nowrap tabular-nums">{log.timestamp.slice(0, 16).replace('T', ' ')}</td>
                    <td className="p-3.5 whitespace-nowrap text-fg-soft">{eventLabel(log.event_type)}</td>
                    <td className="p-3.5 text-fg min-w-[220px]">{log.action}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      {isPerson(log.actor) ? (
                        <span className="inline-flex items-center gap-1.5 text-fg-soft">
                          <span className="w-5 h-5 rounded-full bg-accent/15 text-accent text-[10px] font-semibold flex items-center justify-center">
                            {who(log.actor).charAt(0).toUpperCase()}
                          </span>
                          {who(log.actor)}
                        </span>
                      ) : (
                        <span className="text-muted">{log.actor === 'anonymous' ? 'Not signed in' : 'System'}</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      {flaggedIds.has(log.id) ? (
                        <span className="inline-flex items-center gap-1 text-rose-400" title="Flagged by the integrity check">
                          <ShieldAlert className="w-3.5 h-3.5" /> Altered
                        </span>
                      ) : log.status === 'SUCCESS' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Success
                        </span>
                      ) : log.status === 'WARNING' ? (
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <AlertTriangle className="w-3.5 h-3.5" /> Warning
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-400">
                          <XCircle className="w-3.5 h-3.5" /> {log.status ? eventLabel(log.status) : 'Error'}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLog(log);
                        }}
                        className="text-accent hover:underline"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filteredLogs.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-line text-xs text-muted">
            <span>
              Showing {currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, filteredLogs.length)} of{' '}
              {filteredLogs.length}
              {q && ` matching “${query.trim()}”`}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 0}
                className="px-2.5 py-1.5 rounded-lg btn-soft text-fg-soft flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <span className="tabular-nums text-fg-soft">
                Page {currentPage + 1} of {pageCount}
              </span>
              <button
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= pageCount - 1}
                className="px-2.5 py-1.5 rounded-lg btn-soft text-fg-soft flex items-center gap-1 disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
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
            className="card p-5 sm:p-6 rounded-xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-line pb-3">
              <h3 className="text-sm font-semibold text-fg flex items-center space-x-2">
                <FileText className="w-4 h-4 text-accent" />
                <span>Record #{selectedLog.id}</span>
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
                <span>Time:</span>
                <span className="text-fg font-mono">{selectedLog.timestamp}</span>
              </div>
              <div className="flex justify-between gap-4 text-muted">
                <span className="shrink-0">Hash:</span>
                <span className="text-accent font-mono text-[11px] select-all break-all text-right">{selectedLog.record_hash}</span>
              </div>
              <div className="flex justify-between gap-4 text-muted">
                <span className="shrink-0">Previous hash:</span>
                <span className="text-fg-soft font-mono text-[11px] select-all break-all text-right">
                  {selectedLog.prev_hash ?? '—'}
                </span>
              </div>
              <div className="flex justify-between gap-4 text-muted">
                <span className="shrink-0">Type:</span>
                <span className="text-fg text-right">
                  {selectedLog.hash_version >= 2
                    ? 'Linked record'
                    : 'Older record (checked on its own)'}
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
              <div className="eyebrow mb-1.5">Details</div>
              <pre className="bg-surface-2 border border-line rounded-xl p-4 text-[11px] font-mono text-fg-soft overflow-auto max-h-72">
                {JSON.stringify(selectedLog.details, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-xl btn-soft text-fg text-xs"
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
