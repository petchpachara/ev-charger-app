import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, CreateStationRequest, Station } from '../../types';

export function StationCreatePage() {
  const navigate = useNavigate();

  const [form, setForm] = useState<CreateStationRequest>({
    name: '',
    latitude: 0,
    longitude: 0,
    address: '',
    operatingHours: '',
    facilities: [],
  });
  const [facilitiesInput, setFacilitiesInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function updateField<K extends keyof CreateStationRequest>(
    field: K,
    value: CreateStationRequest[K],
  ) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const payload: CreateStationRequest = {
        ...form,
        facilities: facilitiesInput
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean),
      };

      await apiClient.post<ApiResponse<Station>>('/stations', payload);
      navigate('/stations');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to create station');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        Create Station
      </h1>

      <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-2xl">
        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg border border-red-200 mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Station Name
            </label>
            <input
              id="name"
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="e.g. Central World Charging Hub"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="latitude"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Latitude
              </label>
              <input
                id="latitude"
                type="number"
                step="any"
                value={form.latitude || ''}
                onChange={(e) =>
                  updateField('latitude', parseFloat(e.target.value) || 0)
                }
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="13.7563"
              />
            </div>
            <div>
              <label
                htmlFor="longitude"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Longitude
              </label>
              <input
                id="longitude"
                type="number"
                step="any"
                value={form.longitude || ''}
                onChange={(e) =>
                  updateField('longitude', parseFloat(e.target.value) || 0)
                }
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="100.5018"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="address"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Address
            </label>
            <input
              id="address"
              type="text"
              value={form.address}
              onChange={(e) => updateField('address', e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="999 Rama I Rd, Pathum Wan, Bangkok"
            />
          </div>

          <div>
            <label
              htmlFor="operatingHours"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Operating Hours
            </label>
            <input
              id="operatingHours"
              type="text"
              value={form.operatingHours || ''}
              onChange={(e) => updateField('operatingHours', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="24/7 or 06:00-22:00"
            />
          </div>

          <div>
            <label
              htmlFor="facilities"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Facilities (comma-separated)
            </label>
            <input
              id="facilities"
              type="text"
              value={facilitiesInput}
              onChange={(e) => setFacilitiesInput(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="WiFi, Restroom, Coffee Shop"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Creating...' : 'Create Station'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/stations')}
              className="px-5 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
