import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import { StatusBadge } from '../../components/status-badge';
import { ConnectorForm } from './connector-form';
import type {
  ApiResponse,
  Connector,
  CreateConnectorRequest,
  Station,
  UpdateConnectorRequest,
  UpdateStationRequest,
} from '../../types';

export function StationDetailPage() {
  const { id } = useParams<{ id: string }>();

  const [station, setStation] = useState<Station | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Edit station form state
  const [editForm, setEditForm] = useState<UpdateStationRequest>({});
  const [editLoading, setEditLoading] = useState(false);

  // Connector form state
  const [showConnectorForm, setShowConnectorForm] = useState(false);
  const [editingConnector, setEditingConnector] = useState<Connector | undefined>();
  const [connectorLoading, setConnectorLoading] = useState(false);

  // Delete confirmation
  const [deletingConnectorId, setDeletingConnectorId] = useState<string | null>(null);

  useEffect(() => {
    fetchStation();
  }, [id]);

  async function fetchStation() {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<ApiResponse<Station>>(
        `/stations/${id}`,
      );
      setStation(response.data);
      setEditForm({
        name: response.data.name,
        address: response.data.address,
        latitude: response.data.latitude,
        longitude: response.data.longitude,
        operatingHours: response.data.operatingHours || '',
        isActive: response.data.isActive,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load station');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleEditStation(e: FormEvent) {
    e.preventDefault();
    setEditLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await apiClient.patch<ApiResponse<Station>>(
        `/stations/${id}`,
        editForm,
      );
      setStation(response.data);
      setSuccess('Station updated successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to update station');
      }
    } finally {
      setEditLoading(false);
    }
  }

  async function handleConnectorSubmit(
    data: CreateConnectorRequest | UpdateConnectorRequest,
  ) {
    setConnectorLoading(true);
    setError('');
    try {
      if (editingConnector) {
        await apiClient.patch<ApiResponse<Connector>>(
          `/stations/${id}/connectors/${editingConnector.id}`,
          data,
        );
        setSuccess('Connector updated');
      } else {
        await apiClient.post<ApiResponse<Connector>>(
          `/stations/${id}/connectors`,
          data,
        );
        setSuccess('Connector added');
      }
      setShowConnectorForm(false);
      setEditingConnector(undefined);
      await fetchStation();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to save connector');
      }
    } finally {
      setConnectorLoading(false);
    }
  }

  async function handleDeleteConnector(connectorId: string) {
    setError('');
    try {
      await apiClient.delete(`/stations/${id}/connectors/${connectorId}`);
      setDeletingConnectorId(null);
      setSuccess('Connector deleted');
      await fetchStation();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to delete connector');
      }
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>;
  }

  if (!station) {
    return (
      <div className="text-center py-12 text-red-600">
        {error || 'Station not found'}
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        Station: {station.name}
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

      {/* Station Edit Form */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Station Details
        </h2>
        <form onSubmit={handleEditStation} className="space-y-4 max-w-2xl">
          <div>
            <label
              htmlFor="edit-name"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Name
            </label>
            <input
              id="edit-name"
              type="text"
              value={editForm.name || ''}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, name: e.target.value }))
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="edit-address"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Address
            </label>
            <input
              id="edit-address"
              type="text"
              value={editForm.address || ''}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, address: e.target.value }))
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="edit-lat"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Latitude
              </label>
              <input
                id="edit-lat"
                type="number"
                step="any"
                value={editForm.latitude ?? ''}
                onChange={(e) =>
                  setEditForm((prev) => ({
                    ...prev,
                    latitude: parseFloat(e.target.value) || 0,
                  }))
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="edit-lng"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Longitude
              </label>
              <input
                id="edit-lng"
                type="number"
                step="any"
                value={editForm.longitude ?? ''}
                onChange={(e) =>
                  setEditForm((prev) => ({
                    ...prev,
                    longitude: parseFloat(e.target.value) || 0,
                  }))
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-hours"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Operating Hours
            </label>
            <input
              id="edit-hours"
              type="text"
              value={editForm.operatingHours || ''}
              onChange={(e) =>
                setEditForm((prev) => ({
                  ...prev,
                  operatingHours: e.target.value,
                }))
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="edit-active"
              type="checkbox"
              checked={editForm.isActive ?? true}
              onChange={(e) =>
                setEditForm((prev) => ({
                  ...prev,
                  isActive: e.target.checked,
                }))
              }
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label
              htmlFor="edit-active"
              className="text-sm font-medium text-gray-700"
            >
              Active
            </label>
          </div>

          <button
            type="submit"
            disabled={editLoading}
            className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {editLoading ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {/* Zones */}
      {station.zones && station.zones.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Zones</h2>
          <div className="flex flex-wrap gap-2">
            {station.zones.map((zone) => (
              <span
                key={zone.id}
                className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-blue-50 text-blue-700 border border-blue-200"
              >
                {zone.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Connectors */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Connectors</h2>
          <button
            onClick={() => {
              setEditingConnector(undefined);
              setShowConnectorForm(true);
            }}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            Add Connector
          </button>
        </div>

        {station.connectors && station.connectors.length > 0 ? (
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">
                  Type
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">
                  Power (kW)
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">
                  Pricing Tier
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {station.connectors.map((connector) => (
                <tr key={connector.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm text-gray-900">
                    {connector.connectorType}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {connector.powerKw}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {connector.pricingTier}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={connector.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditingConnector(connector);
                          setShowConnectorForm(true);
                        }}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() =>
                          setDeletingConnectorId(connector.id)
                        }
                        className="text-red-600 hover:text-red-800 text-sm font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-gray-500 text-sm">
            No connectors yet. Add one to get started.
          </p>
        )}
      </div>

      {/* Connector Form Modal */}
      {showConnectorForm && (
        <ConnectorForm
          connector={editingConnector}
          onSubmit={handleConnectorSubmit}
          onCancel={() => {
            setShowConnectorForm(false);
            setEditingConnector(undefined);
          }}
          loading={connectorLoading}
        />
      )}

      {/* Delete Confirmation Dialog */}
      {deletingConnectorId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-2">
              Delete Connector
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Are you sure you want to delete this connector? This action cannot
              be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => handleDeleteConnector(deletingConnectorId)}
                className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
              <button
                onClick={() => setDeletingConnectorId(null)}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
