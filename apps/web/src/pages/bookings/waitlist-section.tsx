import { useEffect, useState, useCallback } from 'react';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, WaitlistEntry } from '../../types';

export function WaitlistSection() {
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.get<ApiResponse<WaitlistEntry[]>>('/waitlist/me');
      setEntries(response.data);
    } catch (err) {
      console.error('Failed to fetch waitlist entries:', err);
      setError('Failed to load waitlist entries');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  async function handleLeave(entryId: string) {
    setLeavingId(entryId);
    try {
      await apiClient.delete(`/waitlist/${entryId}`);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to leave waitlist');
      }
    } finally {
      setLeavingId(null);
    }
  }

  const statusColors: Record<WaitlistEntry['status'], string> = {
    WAITING: 'bg-yellow-100 text-yellow-800',
    NOTIFIED: 'bg-blue-100 text-blue-800',
    EXPIRED: 'bg-gray-100 text-gray-800',
    CONVERTED: 'bg-green-100 text-green-800',
  };

  if (loading) {
    return (
      <div className="py-4">
        <p className="text-sm text-gray-500">Loading waitlist...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-4">
        <p className="text-sm text-red-500">{error}</p>
        <button
          onClick={fetchEntries}
          className="text-xs text-blue-600 hover:text-blue-700 mt-1"
        >
          Retry
        </button>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="py-6 text-center">
        <p className="text-sm text-gray-500">No waitlist entries</p>
        <p className="text-xs text-gray-400 mt-1">
          Join a waitlist from a station detail page when all connectors are busy
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="bg-white border border-gray-200 rounded-lg p-4"
        >
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-medium text-gray-900">
                  Position #{entry.position}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[entry.status]}`}
                >
                  {entry.status}
                </span>
              </div>
              <p className="text-xs text-gray-500">
                Station: {entry.stationId.slice(0, 8)}...
              </p>
              {entry.connectorType && (
                <p className="text-xs text-gray-500">
                  Type: {entry.connectorType.replace(/_/g, ' ')}
                </p>
              )}
              {entry.notifiedAt && (
                <p className="text-xs text-blue-600 mt-1">
                  Notified: {new Date(entry.notifiedAt).toLocaleString()}
                </p>
              )}
              {entry.expiresAt && entry.status === 'NOTIFIED' && (
                <p className="text-xs text-orange-600">
                  Expires: {new Date(entry.expiresAt).toLocaleString()}
                </p>
              )}
              <p className="text-xs text-gray-400 mt-1">
                Joined: {new Date(entry.createdAt).toLocaleString()}
              </p>
            </div>

            {entry.status === 'WAITING' && (
              <button
                onClick={() => handleLeave(entry.id)}
                disabled={leavingId === entry.id}
                className="px-3 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
              >
                {leavingId === entry.id ? 'Leaving...' : 'Leave'}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
