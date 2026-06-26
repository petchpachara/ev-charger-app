import { useEffect, useState } from 'react';
import { apiClient, ApiError } from '../../api/client';
import type { ChargingSession, SessionStatus } from '../../types';

interface HistoryResponse {
  data: {
    items: ChargingSession[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  };
  error: { code: string; message: string } | null;
  meta: { requestId: string; timestamp: string };
}

const statusColors: Record<SessionStatus, string> = {
  STARTING: 'bg-yellow-100 text-yellow-800',
  CHARGING: 'bg-blue-100 text-blue-800',
  COMPLETING: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  IDLE: 'bg-orange-100 text-orange-800',
};

function formatDuration(start: string | null, end: string | null): string {
  if (!start || !end) return '—';
  const ms = new Date(end).getTime() - new Date(start).getTime();
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function estimateCost(kwh: number): string {
  return (kwh * 7).toFixed(2);
}

export function SessionHistory() {
  const [sessions, setSessions] = useState<ChargingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    async function fetchHistory() {
      setLoading(true);
      setError(null);
      try {
        const response = await apiClient.get<HistoryResponse>(
          `/sessions/history?page=${page}&limit=10`,
        );
        setSessions(response.data.items);
        setTotalPages(response.data.meta.totalPages);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Failed to load session history');
        }
      } finally {
        setLoading(false);
      }
    }

    fetchHistory();
  }, [page]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <p className="text-sm text-gray-500">Loading history...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-sm text-red-700">{error}</p>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-4xl">📋</p>
        <p className="text-sm text-gray-500 mt-2">No charging history yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sessions.map((session) => (
        <div
          key={session.id}
          className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-900">
                {formatDate(session.createdAt)}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[session.status]}`}
              >
                {session.status}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-500">
              <span>⏱ {formatDuration(session.startTime, session.endTime)}</span>
              <span>⚡ {session.currentKwh.toFixed(2)} kWh</span>
              <span>💰 ฿{estimateCost(session.currentKwh)}</span>
            </div>
          </div>
          <span className="text-xs text-gray-400 font-mono">{session.id.slice(0, 8)}</span>
        </div>
      ))}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-xs text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
