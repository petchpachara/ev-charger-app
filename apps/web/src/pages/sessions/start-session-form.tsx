import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, ChargingSession, PricingRate, StartSessionRequest, TargetMode } from '../../types';

interface PricingRateListResponse {
  data: PricingRate[];
  error: { code: string; message: string } | null;
  meta: { requestId: string; timestamp: string };
}

interface StartSessionFormProps {
  connectorId: string;
  connectorLabel: string;
  connectorType?: string;
  onClose: () => void;
}

const TARGET_MODES: { value: TargetMode; label: string; description: string }[] = [
  { value: 'FULL', label: 'Full Charge', description: 'Charge until battery is full' },
  { value: 'TARGET_KWH', label: 'Target kWh', description: 'Stop at specific energy amount' },
  { value: 'TARGET_MINUTES', label: 'Target Minutes', description: 'Stop after specific duration' },
];

export function StartSessionForm({ connectorId, connectorLabel, connectorType, onClose }: StartSessionFormProps) {
  const navigate = useNavigate();
  const [targetMode, setTargetMode] = useState<TargetMode>('FULL');
  const [targetValue, setTargetValue] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentRate, setCurrentRate] = useState<PricingRate | null>(null);
  const [rateLoading, setRateLoading] = useState(true);

  useEffect(() => {
    async function fetchRate() {
      setRateLoading(true);
      try {
        const res = await apiClient.get<PricingRateListResponse>('/pricing/current-rate');
        // Find rate matching this connector type
        const matchedRate = connectorType
          ? res.data.find((r) => r.connectorType === connectorType)
          : res.data[0];
        setCurrentRate(matchedRate || res.data[0] || null);
      } catch {
        // Non-critical: rate display is informational
        setCurrentRate(null);
      } finally {
        setRateLoading(false);
      }
    }
    fetchRate();
  }, [connectorType]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const body: StartSessionRequest = { connectorId };

    if (targetMode !== 'FULL') {
      const numValue = parseFloat(targetValue);
      if (isNaN(numValue) || numValue <= 0) {
        setError('Please enter a valid target value');
        setLoading(false);
        return;
      }
      body.targetMode = targetMode;
      body.targetValue = numValue;
    } else {
      body.targetMode = 'FULL';
    }

    try {
      await apiClient.post<ApiResponse<ChargingSession>>('/sessions/start', body);
      navigate('/sessions');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to start charging session');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Start Charging</h3>
          <p className="text-xs text-gray-500 mt-0.5">{connectorLabel}</p>
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-lg"
          aria-label="Close start session form"
        >
          ✕
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Mode selection */}
          <div>
            <label className="text-xs font-medium text-gray-700 block mb-2">
              Charging Mode
            </label>
            <div className="space-y-2">
              {TARGET_MODES.map((mode) => (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => {
                    setTargetMode(mode.value);
                    setTargetValue('');
                    setError(null);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    targetMode === mode.value
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="text-sm font-medium text-gray-900">{mode.label}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{mode.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Target value input */}
          {targetMode === 'TARGET_KWH' && (
            <div>
              <label htmlFor="targetValue" className="text-xs font-medium text-gray-700 block mb-1">
                Target Energy (kWh)
              </label>
              <input
                id="targetValue"
                type="number"
                min="1"
                max="200"
                step="0.1"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder="e.g. 30"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
          )}

          {targetMode === 'TARGET_MINUTES' && (
            <div>
              <label htmlFor="targetValue" className="text-xs font-medium text-gray-700 block mb-1">
                Target Duration (minutes)
              </label>
              <input
                id="targetValue"
                type="number"
                min="5"
                max="480"
                step="5"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder="e.g. 60"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="p-4 border-t border-gray-200 space-y-3">
          {/* Current Rate Info */}
          {!rateLoading && currentRate && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
              <p className="text-xs font-medium text-blue-700">
                Current Rate: {currentRate.currentRate} ฿/kWh ({currentRate.period})
              </p>
              <p className="text-xs text-blue-600 mt-0.5">
                Peak: {currentRate.peakRatePerKwh} ฿/kWh ({currentRate.peakHoursStart}–{currentRate.peakHoursEnd})
                {' · '}Off-peak: {currentRate.offPeakRatePerKwh} ฿/kWh
              </p>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <p className="text-xs text-red-700">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full px-4 py-2.5 text-sm font-medium text-white rounded-lg transition-colors ${
              loading
                ? 'bg-green-400 cursor-not-allowed'
                : 'bg-green-600 hover:bg-green-700'
            }`}
          >
            {loading ? 'Starting...' : '⚡ Start Charging'}
          </button>
        </div>
      </form>
    </div>
  );
}
