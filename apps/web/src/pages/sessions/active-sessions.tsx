import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import { SessionHistory } from './session-history';
import type { ApiResponse, ChargingSession } from '../../types';

const POLL_INTERVAL = 5000;

const statusColors: Record<string, string> = {
  STARTING: 'bg-yellow-100 text-yellow-800',
  CHARGING: 'bg-blue-100 text-blue-800',
  COMPLETING: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  IDLE: 'bg-orange-100 text-orange-800',
};

function formatElapsed(startTime: string | null): string {
  if (!startTime) return '00:00:00';
  const elapsed = Date.now() - new Date(startTime).getTime();
  const hours = Math.floor(elapsed / 3600000);
  const minutes = Math.floor((elapsed % 3600000) / 60000);
  const seconds = Math.floor((elapsed % 60000) / 1000);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function estimateCost(kwh: number): string {
  // Rough estimate: 7 THB/kWh average
  return (kwh * 7).toFixed(2);
}

function SessionCard({ session, onStop }: { session: ChargingSession; onStop: (id: string) => void }) {
  const [elapsed, setElapsed] = useState(formatElapsed(session.startTime));
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsed(formatElapsed(session.startTime));
    }, 1000);
    return () => clearInterval(timer);
  }, [session.startTime]);

  const progress = session.targetMode === 'TARGET_KWH' && session.targetValue
    ? Math.min((session.currentKwh / session.targetValue) * 100, 100)
    : session.targetMode === 'TARGET_MINUTES' && session.targetValue && session.startTime
      ? Math.min(((Date.now() - new Date(session.startTime).getTime()) / (session.targetValue * 60000)) * 100, 100)
      : null;

  async function handleStop() {
    setStopping(true);
    onStop(session.id);
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">⚡</span>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[session.status] || 'bg-gray-100 text-gray-800'}`}
          >
            {session.status}
          </span>
        </div>
        <span className="text-xs text-gray-500 font-mono">{session.id.slice(0, 8)}</span>
      </div>

      {/* Main metrics */}
      <div className="grid grid-cols-2 gap-4">
        <div className="text-center">
          <p className="text-3xl font-bold text-gray-900">{session.currentKwh.toFixed(2)}</p>
          <p className="text-xs text-gray-500 mt-1">kWh charged</p>
        </div>
        <div className="text-center">
          <p className="text-3xl font-bold text-gray-900">{session.currentPower.toFixed(1)}</p>
          <p className="text-xs text-gray-500 mt-1">kW power</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-50 rounded-lg p-3 text-center">
          <p className="text-sm font-semibold text-gray-900 font-mono">{elapsed}</p>
          <p className="text-xs text-gray-500">elapsed</p>
        </div>
        <div className="bg-gray-50 rounded-lg p-3 text-center">
          <p className="text-sm font-semibold text-gray-900">฿{estimateCost(session.currentKwh)}</p>
          <p className="text-xs text-gray-500">est. cost</p>
        </div>
      </div>

      {/* Progress bar */}
      {progress !== null && (
        <div>
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>Progress</span>
            <span>{progress.toFixed(1)}%</span>
          </div>
          <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          {session.targetMode === 'TARGET_KWH' && (
            <p className="text-xs text-gray-400 mt-1 text-right">
              {session.currentKwh.toFixed(2)} / {session.targetValue} kWh
            </p>
          )}
          {session.targetMode === 'TARGET_MINUTES' && (
            <p className="text-xs text-gray-400 mt-1 text-right">
              Target: {session.targetValue} min
            </p>
          )}
        </div>
      )}

      {/* Stop button */}
      {(session.status === 'CHARGING' || session.status === 'STARTING') && (
        <button
          onClick={handleStop}
          disabled={stopping}
          className="w-full px-4 py-3 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
        >
          {stopping ? 'Stopping...' : 'Stop Charging'}
        </button>
      )}

      {session.status === 'IDLE' && (
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 text-center">
          <p className="text-xs text-orange-700">
            Idle fee accruing: ฿{session.totalIdleFee.toFixed(2)} ({session.idleFeePerMinute} ฿/min)
          </p>
        </div>
      )}
    </div>
  );
}

export function ActiveSessionsPage() {
  const [sessions, setSessions] = useState<ChargingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'active' | 'history'>('active');

  const fetchActive = useCallback(async () => {
    try {
      const response = await apiClient.get<ApiResponse<ChargingSession[]>>('/sessions/active');
      setSessions(response.data);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load active sessions');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActive();
    const interval = setInterval(fetchActive, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchActive]);

  async function handleStop(sessionId: string) {
    try {
      await apiClient.post<ApiResponse<ChargingSession>>(`/sessions/${sessionId}/stop`);
      // Refresh immediately after stop
      await fetchActive();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to stop session');
      }
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">Charging</h2>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setTab('active')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === 'active'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Active Sessions
          </button>
          <button
            onClick={() => setTab('history')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === 'history'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            History
          </button>
        </div>

        {tab === 'active' && (
          <>
            {loading && (
              <div className="flex items-center justify-center h-32">
                <p className="text-sm text-gray-500">Loading...</p>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            {!loading && !error && sessions.length === 0 && (
              <div className="text-center py-12 space-y-3">
                <p className="text-4xl">🔋</p>
                <p className="text-sm text-gray-500">No active sessions</p>
                <Link
                  to="/map"
                  className="inline-block px-4 py-2 text-sm font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"
                >
                  Find a station on the map
                </Link>
              </div>
            )}

            {!loading && sessions.length > 0 && (
              <div className="space-y-4">
                {sessions.map((session) => (
                  <SessionCard key={session.id} session={session} onStop={handleStop} />
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'history' && <SessionHistory />}
      </div>
    </div>
  );
}
