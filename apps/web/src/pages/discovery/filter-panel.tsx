import { useState, useMemo } from 'react';
import type { NearbyStation } from '../../types';

interface Filters {
  connectorType: string[];
  minPowerKw: string;
  pricingTier: string;
  availableOnly: boolean;
}

interface FilterPanelProps {
  filters: Filters;
  onApply: (filters: Filters) => void;
  onClose: () => void;
  stations: NearbyStation[];
  userLocation: { lat: number; lng: number } | null;
  onSelectStation: (id: string) => void;
}

const CONNECTOR_TYPES = [
  { value: 'AC_TYPE_2', label: 'AC Type 2' },
  { value: 'DC_CCS2', label: 'CCS2' },
  { value: 'DC_CHADEMO', label: 'CHAdeMO' },
];

const POWER_PRESETS = [
  { value: '', label: 'Any' },
  { value: '22', label: '22kW+' },
  { value: '50', label: '50kW+' },
  { value: '150', label: '150kW+' },
];

const PRICING_TIERS = [
  { value: '', label: 'All' },
  { value: 'AC_STANDARD', label: 'AC Standard' },
  { value: 'DC_FAST', label: 'DC Fast' },
  { value: 'DC_ULTRA', label: 'DC Ultra' },
];

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/** Toggle pill used for connector type / power / pricing selectors. */
function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`px-3 h-9 rounded-full text-sm font-medium border transition-colors ${
        active
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400 hover:bg-blue-50'
      }`}
    >
      {children}
    </button>
  );
}

interface NearbyItem {
  id: string;
  name: string;
  distance: number;
  available: number;
  total: number;
  maxPowerKw: number;
  types: string[];
}

function connectorTypeShort(type: string): string {
  if (type.includes('CCS')) return 'CCS2';
  if (type.includes('CHADEMO')) return 'CHAdeMO';
  if (type.includes('AC')) return 'AC';
  return type;
}

function NearbyList({
  items,
  onSelect,
}: {
  items: NearbyItem[];
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      {items.map((item) => {
        const hasAvailable = item.available > 0;
        return (
          <button
            key={item.id}
            onClick={() => onSelect(item.id)}
            className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-blue-50 active:bg-blue-100 transition-colors border border-gray-100 flex items-center gap-3"
          >
            {/* Availability status dot */}
            <span
              className={`shrink-0 w-2.5 h-2.5 rounded-full ${
                hasAvailable ? 'bg-green-500' : 'bg-red-500'
              }`}
              aria-hidden="true"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-gray-900 truncate">
                  {item.name}
                </span>
                <span className="text-xs text-gray-500 whitespace-nowrap">
                  {formatDistance(item.distance)}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`text-xs font-medium ${
                    hasAvailable ? 'text-green-600' : 'text-red-500'
                  }`}
                >
                  {item.available}/{item.total} free
                </span>
                {item.maxPowerKw > 0 && (
                  <span className="text-xs text-gray-400">
                    · up to {item.maxPowerKw}kW
                  </span>
                )}
                {item.types.length > 0 && (
                  <span className="text-xs text-gray-400 truncate">
                    · {item.types.map(connectorTypeShort).join(', ')}
                  </span>
                )}
              </div>
            </div>

            <span className="shrink-0 text-gray-300" aria-hidden="true">
              ›
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function FilterPanel({
  filters,
  onApply,
  onClose,
  stations,
  userLocation,
  onSelectStation,
}: FilterPanelProps) {
  const [localFilters, setLocalFilters] = useState<Filters>({ ...filters });

  const activeCount =
    localFilters.connectorType.length +
    (localFilters.minPowerKw ? 1 : 0) +
    (localFilters.pricingTier ? 1 : 0) +
    (localFilters.availableOnly ? 1 : 0);

  // Suggested stations: closest first, but surface ones with availability on top.
  const nearbyItems = useMemo<NearbyItem[]>(() => {
    if (!userLocation) return [];
    return stations
      .map((s) => ({
        id: s.id,
        name: s.name,
        distance: haversineDistance(
          userLocation.lat,
          userLocation.lng,
          s.latitude,
          s.longitude,
        ),
        available: s.connectorSummary.available,
        total: s.connectorSummary.total,
        maxPowerKw: s.connectorSummary.maxPowerKw,
        types: s.connectorSummary.types ?? [],
      }))
      .sort((a, b) => {
        // Available stations first, then by distance
        const aFree = a.available > 0 ? 0 : 1;
        const bFree = b.available > 0 ? 0 : 1;
        if (aFree !== bFree) return aFree - bFree;
        return a.distance - b.distance;
      })
      .slice(0, 5);
  }, [stations, userLocation]);

  const handleConnectorTypeToggle = (type: string) => {
    setLocalFilters((prev) => {
      const types = prev.connectorType.includes(type)
        ? prev.connectorType.filter((t) => t !== type)
        : [...prev.connectorType, type];
      return { ...prev, connectorType: types };
    });
  };

  const handleApply = () => {
    onApply(localFilters);
  };

  const handleReset = () => {
    const resetFilters: Filters = {
      connectorType: [],
      minPowerKw: '',
      pricingTier: '',
      availableOnly: false,
    };
    setLocalFilters(resetFilters);
    onApply(resetFilters);
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="md:hidden absolute inset-0 bg-black/30 z-10"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="absolute top-16 left-4 right-4 md:right-auto md:w-80 bg-white rounded-xl shadow-xl z-20 border border-gray-200 max-h-[calc(100%-5rem)] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 sticky top-0 bg-white rounded-t-xl">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Filters</h3>
            {activeCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
                {activeCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {activeCount > 0 && (
              <button
                onClick={handleReset}
                className="text-xs font-medium text-gray-500 hover:text-gray-700 px-2 py-1 rounded-md hover:bg-gray-100"
              >
                Clear all
              </button>
            )}
            <button
              onClick={onClose}
              className="flex items-center justify-center w-8 h-8 -mr-1 text-gray-400 hover:text-gray-600 text-lg rounded-full hover:bg-gray-100"
              aria-label="Close filters"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Suggested stations */}
        <div className="p-4 border-b border-gray-200">
          <h4 className="text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">
            Suggested for you
          </h4>
          {userLocation ? (
            nearbyItems.length > 0 ? (
              <NearbyList items={nearbyItems} onSelect={onSelectStation} />
            ) : (
              <p className="text-xs text-gray-500 py-2">No stations found nearby</p>
            )
          ) : (
            <div className="flex items-start gap-2 rounded-lg bg-gray-50 px-3 py-2.5">
              <span aria-hidden="true">📍</span>
              <p className="text-xs text-gray-500">
                Enable location (tap “Locate Me”) to see the closest available
                stations here.
              </p>
            </div>
          )}
        </div>

        {/* Filter controls */}
        <div className="p-4 space-y-5">
          {/* Connector Type */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">
              Connector Type
            </label>
            <div className="flex flex-wrap gap-2">
              {CONNECTOR_TYPES.map((type) => (
                <Chip
                  key={type.value}
                  active={localFilters.connectorType.includes(type.value)}
                  onClick={() => handleConnectorTypeToggle(type.value)}
                >
                  {type.label}
                </Chip>
              ))}
            </div>
          </div>

          {/* Min Power */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">
              Minimum Power
            </label>
            <div className="flex flex-wrap gap-2">
              {POWER_PRESETS.map((preset) => (
                <Chip
                  key={preset.value}
                  active={localFilters.minPowerKw === preset.value}
                  onClick={() =>
                    setLocalFilters((prev) => ({ ...prev, minPowerKw: preset.value }))
                  }
                >
                  {preset.label}
                </Chip>
              ))}
            </div>
          </div>

          {/* Pricing Tier */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">
              Pricing Tier
            </label>
            <div className="flex flex-wrap gap-2">
              {PRICING_TIERS.map((tier) => (
                <Chip
                  key={tier.value || 'all'}
                  active={localFilters.pricingTier === tier.value}
                  onClick={() =>
                    setLocalFilters((prev) => ({ ...prev, pricingTier: tier.value }))
                  }
                >
                  {tier.label}
                </Chip>
              ))}
            </div>
          </div>

          {/* Available Only — toggle switch */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-sm font-medium text-gray-800">Available only</p>
              <p className="text-xs text-gray-500">Hide full or offline stations</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={localFilters.availableOnly}
              onClick={() =>
                setLocalFilters((prev) => ({
                  ...prev,
                  availableOnly: !prev.availableOnly,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                localFilters.availableOnly ? 'bg-green-500' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  localFilters.availableOnly ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 p-4 border-t border-gray-200 sticky bottom-0 bg-white rounded-b-xl">
          <button
            onClick={handleReset}
            disabled={activeCount === 0}
            className="flex-1 h-11 px-3 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Reset
          </button>
          <button
            onClick={handleApply}
            className="flex-[2] h-11 px-3 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            {activeCount > 0 ? `Apply ${activeCount} filter${activeCount > 1 ? 's' : ''}` : 'Apply'}
          </button>
        </div>
      </div>
    </>
  );
}
