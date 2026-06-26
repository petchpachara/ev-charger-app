import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../../api/client';
import type {
  ApiResponse,
  CreateZoneRequest,
  Station,
  Zone,
} from '../../types';

export function ZoneManagePage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create zone form
  const [zoneName, setZoneName] = useState('');
  const [zoneDescription, setZoneDescription] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Assign station to zone
  const [selectedStationId, setSelectedStationId] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [assignLoading, setAssignLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchZones() {
    try {
      const zonesRes = await apiClient.get<ApiResponse<Zone[]>>('/zones');
      setZones(zonesRes.data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load zones');
      }
    }
  }

  async function fetchData() {
    setLoading(true);
    try {
      const stationsRes = await apiClient.get<{
        data: { items: Station[]; meta: { total: number; page: number; limit: number; totalPages: number } };
        error: null;
        meta: { requestId: string; timestamp: string };
      }>('/stations?page=1&limit=100');
      setStations(stationsRes.data.items);

      await fetchZones();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load data');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateZone(e: FormEvent) {
    e.preventDefault();
    setCreateLoading(true);
    setError('');
    setSuccess('');

    try {
      const payload: CreateZoneRequest = {
        name: zoneName,
        description: zoneDescription || undefined,
      };
      const response = await apiClient.post<ApiResponse<Zone>>(
        '/zones',
        payload,
      );
      await fetchZones();
      setZoneName('');
      setZoneDescription('');
      setSuccess(`Zone "${response.data.name}" created successfully`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to create zone');
      }
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleAssignStation(e: FormEvent) {
    e.preventDefault();
    if (!selectedStationId || !selectedZoneId) return;

    setAssignLoading(true);
    setError('');
    setSuccess('');

    try {
      await apiClient.post(
        `/stations/${selectedStationId}/zones`,
        { zoneId: selectedZoneId },
      );
      setSuccess('Station assigned to zone');
      setSelectedStationId('');
      setSelectedZoneId('');
      await fetchZones();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to assign station to zone');
      }
    } finally {
      setAssignLoading(false);
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        Zone Management
      </h1>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg border border-red-200 mb-4">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 text-green-700 text-sm p-3 rounded-lg border border-green-200 mb-4">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Zone */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Create Zone
          </h2>
          <form onSubmit={handleCreateZone} className="space-y-4">
            <div>
              <label
                htmlFor="zone-name"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Zone Name
              </label>
              <input
                id="zone-name"
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g. Bangkok Central"
              />
            </div>
            <div>
              <label
                htmlFor="zone-desc"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Description (optional)
              </label>
              <input
                id="zone-desc"
                type="text"
                value={zoneDescription}
                onChange={(e) => setZoneDescription(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Covers Siam, Silom, Sukhumvit areas"
              />
            </div>
            <button
              type="submit"
              disabled={createLoading}
              className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {createLoading ? 'Creating...' : 'Create Zone'}
            </button>
          </form>
        </div>

        {/* Assign Station to Zone */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Assign Station to Zone
          </h2>
          <form onSubmit={handleAssignStation} className="space-y-4">
            <div>
              <label
                htmlFor="assign-station"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Station
              </label>
              <select
                id="assign-station"
                value={selectedStationId}
                onChange={(e) => setSelectedStationId(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a station</option>
                {stations.map((station) => (
                  <option key={station.id} value={station.id}>
                    {station.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="assign-zone"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Zone
              </label>
              <select
                id="assign-zone"
                value={selectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a zone</option>
                {zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={assignLoading || !selectedStationId || !selectedZoneId}
              className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {assignLoading ? 'Assigning...' : 'Assign'}
            </button>
          </form>
        </div>
      </div>

      {/* Zones List */}
      <div className="mt-6 bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Existing Zones
        </h2>
        {zones.length === 0 ? (
          <p className="text-gray-500 text-sm">
            No zones yet. Create one to get started.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {zones.map((zone) => (
              <div
                key={zone.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium text-gray-900">{zone.name}</h3>
                  {typeof zone.stationCount === 'number' && (
                    <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                      {zone.stationCount} {zone.stationCount === 1 ? 'station' : 'stations'}
                    </span>
                  )}
                </div>
                {zone.description && (
                  <p className="text-sm text-gray-500 mt-1">
                    {zone.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
