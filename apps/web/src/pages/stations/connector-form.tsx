import { useState, type FormEvent } from 'react';
import type {
  Connector,
  ConnectorStatus,
  ConnectorType,
  CreateConnectorRequest,
  PricingTier,
  UpdateConnectorRequest,
} from '../../types';

const connectorTypes: ConnectorType[] = [
  'AC_TYPE_2',
  'DC_CCS2',
  'DC_CHADEMO',
];
const pricingTiers: PricingTier[] = ['AC_STANDARD', 'DC_FAST', 'DC_ULTRA'];
const connectorStatuses: ConnectorStatus[] = [
  'AVAILABLE',
  'OCCUPIED',
  'OFFLINE',
  'MAINTENANCE',
  'RESERVED',
  'FAULTED',
];

interface ConnectorFormProps {
  connector?: Connector;
  onSubmit: (data: CreateConnectorRequest | UpdateConnectorRequest) => Promise<void>;
  onCancel: () => void;
  loading?: boolean;
}

export function ConnectorForm({
  connector,
  onSubmit,
  onCancel,
  loading = false,
}: ConnectorFormProps) {
  const [connectorType, setConnectorType] = useState<ConnectorType>(connector?.connectorType ?? 'DC_CCS2');
  const [powerKw, setPowerKw] = useState(connector?.powerKw ?? 50);
  const [pricingTier, setPricingTier] = useState<PricingTier>(
    connector?.pricingTier ?? 'DC_FAST',
  );
  const [status, setStatus] = useState<ConnectorStatus>(
    connector?.status ?? 'AVAILABLE',
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (connector) {
      await onSubmit({ connectorType, powerKw, pricingTier, status } as any);
    } else {
      await onSubmit({ connectorType, powerKw, pricingTier } as any);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          {connector ? 'Edit Connector' : 'Add Connector'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="conn-type"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Type
            </label>
            <select
              id="conn-type"
              value={connectorType}
              onChange={(e) => setConnectorType(e.target.value as ConnectorType)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {connectorTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="conn-power"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Power (kW)
            </label>
            <input
              id="conn-power"
              type="number"
              min="1"
              value={powerKw}
              onChange={(e) => setPowerKw(parseInt(e.target.value) || 0)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="conn-pricing"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Pricing Tier
            </label>
            <select
              id="conn-pricing"
              value={pricingTier}
              onChange={(e) => setPricingTier(e.target.value as PricingTier)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {pricingTiers.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {connector && (
            <div>
              <label
                htmlFor="conn-status"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Status
              </label>
              <select
                id="conn-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as ConnectorStatus)
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {connectorStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading
                ? 'Saving...'
                : connector
                  ? 'Update Connector'
                  : 'Add Connector'}
            </button>
            <button
              type="button"
              onClick={onCancel}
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
