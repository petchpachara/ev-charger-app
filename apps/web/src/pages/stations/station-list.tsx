import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import type { Station } from '../../types';

interface ConnectorStats {
  total: number;
  available: number;
  occupied: number;
  offline: number;
  faulted: number;
  maintenance: number;
}

function StatsBar({ stats }: { stats: ConnectorStats | null }) {
  if (!stats) return null;

  const items = [
    { label: 'Total', value: stats.total, color: 'bg-gray-100 text-gray-800' },
    { label: 'Available', value: stats.available, color: 'bg-green-100 text-green-800' },
    { label: 'Occupied', value: stats.occupied, color: 'bg-blue-100 text-blue-800' },
    { label: 'Offline', value: stats.offline, color: 'bg-red-100 text-red-800' },
    { label: 'Faulted', value: stats.faulted, color: 'bg-orange-100 text-orange-800' },
    { label: 'Maintenance', value: stats.maintenance, color: 'bg-yellow-100 text-yellow-800' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
      {items.map((item) => (
        <div
          key={item.label}
          className={`rounded-xl p-3 text-center ${item.color}`}
        >
          <p className="text-2xl font-bold">{item.value}</p>
          <p className="text-xs font-medium mt-0.5">{item.label}</p>
        </div>
      ))}
    </div>
  );
}

export function StationListPage() {
  const [stations, setStations] = useState<Station[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<ConnectorStats | null>(null);

  const limit = 10;

  useEffect(() => {
    fetchStations();
  }, [page]);

  useEffect(() => {
    fetchStats();
  }, []);

  async function fetchStats() {
    try {
      const response = await apiClient.get<{ data: ConnectorStats }>(
        '/monitoring/stats',
      );
      setStats(response.data);
    } catch {
      // Stats are non-critical, fail silently
    }
  }

  useEffect(() => {
    fetchStations();
  }, [page]);

  async function fetchStations() {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{
        data: { items: Station[]; meta: { total: number; page: number; limit: number; totalPages: number } };
        error: null;
        meta: { requestId: string; timestamp: string };
      }>(`/stations?page=${page}&limit=${limit}`);
      setStations(response.data.items);
      setTotalPages(response.data.meta.totalPages);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load stations');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Stations</h1>
        <Link
          to="/stations/new"
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          Add Station
        </Link>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg border border-red-200 mb-4">
          {error}
        </div>
      )}

      <StatsBar stats={stats} />

      {loading ? (
        <div className="text-center py-12 text-gray-500">Loading...</div>
      ) : stations.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          No stations found. Create your first station.
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Address
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Connectors
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {stations.map((station) => (
                  <tr key={station.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-medium text-gray-900">
                      {station.name}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {station.address}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {(station as any).connectorCount ?? station.connectors?.length ?? 0}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          station.isActive
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {station.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <Link
                        to={`/stations/${station.id}`}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-gray-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
