import { useEffect, useState } from 'react';
import { apiClient, ApiError } from '../../api/client';
import { StatusBadge } from '../../components/status-badge';
import { BookingForm } from '../bookings/booking-form';
import { StartSessionForm } from '../sessions/start-session-form';
import type { ApiResponse, Booking, ConnectorStatus, JoinWaitlistRequest, StationDetail, WaitlistEntry } from '../../types';

interface StationSheetProps {
  stationId: string;
  onClose: () => void;
}

function isStationOpen(start: string | null, end: string | null): boolean {
  if (!start || !end) return true; // No hours specified means always open
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return currentTime >= start && currentTime <= end;
}

export function StationSheet({ stationId, onClose }: StationSheetProps) {
  const [station, setStation] = useState<StationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingConnector, setBookingConnector] = useState<{ id: string; label: string } | null>(null);
  const [chargingConnector, setChargingConnector] = useState<{ id: string; label: string } | null>(null);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistMessage, setWaitlistMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchDetail() {
      setLoading(true);
      setError(null);
      try {
        const response = await apiClient.get<ApiResponse<StationDetail>>(
          `/discovery/stations/${stationId}`,
        );
        if (!cancelled) {
          setStation(response.data);
        }
      } catch (err) {
        if (!cancelled) {
          setError('Failed to load station details');
          console.error('Station detail error:', err);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [stationId]);

  const isOpen = station
    ? isStationOpen(station.operatingHoursStart, station.operatingHoursEnd)
    : false;

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="md:hidden absolute inset-0 bg-black/40 z-20"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="absolute z-30 bg-white shadow-2xl flex flex-col overflow-hidden
          inset-x-0 bottom-0 h-[82%] rounded-t-2xl
          md:inset-x-auto md:top-0 md:right-0 md:bottom-0 md:h-full md:w-96 md:rounded-none md:border-l md:border-gray-200"
      >
        {/* Mobile drag handle */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-gray-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Station Details</h3>
          <button
            onClick={onClose}
            className="flex items-center justify-center w-9 h-9 -mr-2 text-gray-400 hover:text-gray-600 text-lg rounded-full hover:bg-gray-100"
            aria-label="Close station details"
          >
            ✕
          </button>
        </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading && (
          <div className="flex items-center justify-center h-32">
            <p className="text-sm text-gray-500">Loading...</p>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-center h-32">
            <p className="text-sm text-red-500">{error}</p>
          </div>
        )}

        {station && !loading && (
          <div className="space-y-4">
            {/* Station info */}
            <div>
              <h4 className="text-lg font-semibold text-gray-900">{station.name}</h4>
              {station.address && (
                <p className="text-sm text-gray-500 mt-1">{station.address}</p>
              )}
            </div>

            {/* Operating hours */}
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                  isOpen
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {isOpen ? 'Open' : 'Closed'}
              </span>
              {station.operatingHoursStart && station.operatingHoursEnd && (
                <span className="text-xs text-gray-500">
                  {station.operatingHoursStart} – {station.operatingHoursEnd}
                </span>
              )}
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500">Available</p>
                <p className="text-lg font-semibold text-gray-900">
                  {station.connectorSummary.available}/{station.connectorSummary.total}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500">Max Power</p>
                <p className="text-lg font-semibold text-gray-900">
                  {station.connectorSummary.maxPowerKw} kW
                </p>
              </div>
            </div>

            {/* Connectors list */}
            <div>
              <h5 className="text-sm font-medium text-gray-900 mb-2">Connectors</h5>
              <div className="space-y-2">
                {station.connectors.map((connector) => (
                  <div
                    key={connector.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {connector.connectorType.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-gray-500">
                        {connector.powerKw} kW · {connector.pricingTier.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={connector.status as ConnectorStatus} />
                      {connector.status === 'AVAILABLE' && (
                        <button
                          onClick={() =>
                            setChargingConnector({
                              id: connector.id,
                              label: `${connector.connectorType.replace(/_/g, ' ')} · ${connector.powerKw} kW`,
                            })
                          }
                          className="px-2 py-1 text-xs font-medium text-green-600 border border-green-200 rounded hover:bg-green-50 transition-colors"
                        >
                          Charge
                        </button>
                      )}
                      {/* Booking is for future slots — allowed even if currently OCCUPIED/RESERVED */}
                      {['AVAILABLE', 'OCCUPIED', 'RESERVED'].includes(connector.status) && (
                        <button
                          onClick={() =>
                            setBookingConnector({
                              id: connector.id,
                              label: `${connector.connectorType.replace(/_/g, ' ')} · ${connector.powerKw} kW`,
                            })
                          }
                          className="px-2 py-1 text-xs font-medium text-blue-600 border border-blue-200 rounded hover:bg-blue-50 transition-colors"
                        >
                          Book
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Facilities */}
            {station.facilities.length > 0 && (
              <div>
                <h5 className="text-sm font-medium text-gray-900 mb-2">Facilities</h5>
                <div className="flex flex-wrap gap-1.5">
                  {station.facilities.map((facility) => (
                    <span
                      key={facility}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700"
                    >
                      {facility}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Booking Form overlay */}
      {bookingConnector && (
        <div className="absolute inset-0 bg-white z-30 flex flex-col">
          <BookingForm
            connectorId={bookingConnector.id}
            connectorLabel={bookingConnector.label}
            onClose={() => setBookingConnector(null)}
            onSuccess={(_booking: Booking) => {
              setBookingConnector(null);
            }}
          />
        </div>
      )}

      {/* Start Charging Form overlay */}
      {chargingConnector && !bookingConnector && (
        <div className="absolute inset-0 bg-white z-30 flex flex-col">
          <StartSessionForm
            connectorId={chargingConnector.id}
            connectorLabel={chargingConnector.label}
            onClose={() => setChargingConnector(null)}
          />
        </div>
      )}

      {/* Waitlist / helper text */}
      {!bookingConnector && !chargingConnector && (
        <div className="p-4 border-t border-gray-200 space-y-2">
          {station && station.connectorSummary.available === 0 && (
            <>
              <button
                onClick={async () => {
                  setWaitlistLoading(true);
                  setWaitlistMessage(null);
                  try {
                    const response = await apiClient.post<ApiResponse<WaitlistEntry>>('/waitlist', {
                      stationId,
                    } satisfies JoinWaitlistRequest);
                    setWaitlistMessage(`Joined waitlist at position #${response.data.position}`);
                  } catch (err) {
                    if (err instanceof ApiError) {
                      setWaitlistMessage(err.message);
                    } else {
                      setWaitlistMessage('Failed to join waitlist');
                    }
                  } finally {
                    setWaitlistLoading(false);
                  }
                }}
                disabled={waitlistLoading}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-yellow-600 rounded-lg hover:bg-yellow-700 disabled:opacity-50 transition-colors"
              >
                {waitlistLoading ? 'Joining...' : 'Join Waitlist'}
              </button>
              {waitlistMessage && (
                <p className="text-xs text-center text-gray-600">{waitlistMessage}</p>
              )}
            </>
          )}
          {station && station.connectorSummary.available > 0 && (
            <p className="text-xs text-center text-gray-500">
              Select a connector above to book
            </p>
          )}
        </div>
      )}
      </div>
    </>
  );
}
