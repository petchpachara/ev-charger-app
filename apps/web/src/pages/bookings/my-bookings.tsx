import { useEffect, useState, useCallback } from 'react';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, Booking, BookingStatus } from '../../types';
import { WaitlistSection } from './waitlist-section';

type Tab = 'upcoming' | 'past' | 'waitlist';

interface PaginatedBookingsResponse {
  items: Booking[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

const statusColors: Record<BookingStatus, string> = {
  CONFIRMED: 'bg-blue-100 text-blue-800',
  ACTIVE: 'bg-green-100 text-green-800',
  COMPLETED: 'bg-gray-100 text-gray-800',
  CANCELLED: 'bg-red-100 text-red-800',
  CANCELLED_NO_SHOW: 'bg-orange-100 text-orange-800',
};

function formatCountdown(startTime: string): string {
  const now = new Date();
  const start = new Date(startTime);
  const diffMs = start.getTime() - now.getTime();

  if (diffMs <= 0) return 'Starting now';

  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  if (hours > 0) return `Starts in ${hours}h ${minutes}m`;
  return `Starts in ${minutes}m`;
}

function formatTimeRange(startTime: string, endTime: string): string {
  const start = new Date(startTime);
  const end = new Date(endTime);

  const dateStr = start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const startStr = start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const endStr = end.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  return `${dateStr} · ${startStr} – ${endStr}`;
}

export function MyBookingsPage() {
  const [tab, setTab] = useState<Tab>('upcoming');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.get<ApiResponse<PaginatedBookingsResponse>>(
        `/bookings/me?page=${page}&limit=10`,
      );
      setBookings(response.data.items);
      setTotalPages(response.data.meta.totalPages);
    } catch (err) {
      console.error('Failed to fetch bookings:', err);
      setError('Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    if (tab !== 'waitlist') {
      fetchBookings();
    }
  }, [fetchBookings, tab]);

  async function handleCancel(bookingId: string) {
    setCancellingId(bookingId);
    try {
      await apiClient.delete<ApiResponse<Booking>>(`/bookings/${bookingId}`);
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: 'CANCELLED' as BookingStatus } : b)),
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to cancel booking');
      }
    } finally {
      setCancellingId(null);
    }
  }

  const now = new Date();
  const upcomingBookings = bookings.filter(
    (b) => new Date(b.startTime) > now && (b.status === 'CONFIRMED' || b.status === 'ACTIVE'),
  );
  const pastBookings = bookings.filter(
    (b) =>
      new Date(b.endTime) <= now ||
      b.status === 'COMPLETED' ||
      b.status === 'CANCELLED' ||
      b.status === 'CANCELLED_NO_SHOW',
  );

  const displayedBookings = tab === 'upcoming' ? upcomingBookings : pastBookings;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'past', label: 'Past' },
    { id: 'waitlist', label: 'Waitlist' },
  ];

  return (
    <div className="h-full overflow-y-auto bg-gray-50">
      <div className="max-w-2xl mx-auto p-6">
        <h1 className="text-xl font-semibold text-gray-900 mb-4">My Bookings</h1>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => { setTab(t.id); setPage(1); }}
              className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                tab === t.id
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Waitlist Tab */}
        {tab === 'waitlist' && <WaitlistSection />}

        {/* Bookings Tab */}
        {tab !== 'waitlist' && (
          <>
            {loading && (
              <div className="py-8 text-center">
                <p className="text-sm text-gray-500">Loading bookings...</p>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-4">
                <p className="text-sm text-red-700">{error}</p>
                <button
                  onClick={fetchBookings}
                  className="text-xs text-blue-600 hover:text-blue-700 mt-1"
                >
                  Retry
                </button>
              </div>
            )}

            {!loading && displayedBookings.length === 0 && (
              <div className="py-8 text-center">
                <p className="text-sm text-gray-500">
                  {tab === 'upcoming' ? 'No upcoming bookings' : 'No past bookings'}
                </p>
                {tab === 'upcoming' && (
                  <p className="text-xs text-gray-400 mt-1">
                    Book a connector from the map to get started
                  </p>
                )}
              </div>
            )}

            {!loading && displayedBookings.length > 0 && (
              <div className="space-y-3">
                {displayedBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="bg-white border border-gray-200 rounded-lg p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[booking.status]}`}
                          >
                            {booking.status.replace(/_/g, ' ')}
                          </span>
                          {booking.status === 'CONFIRMED' && new Date(booking.startTime) > now && (
                            <span className="text-xs text-blue-600 font-medium">
                              {formatCountdown(booking.startTime)}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-gray-900 mt-1">
                          {formatTimeRange(booking.startTime, booking.endTime)}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          Connector: {booking.connectorId.slice(0, 8)}...
                        </p>
                      </div>

                      {booking.status === 'CONFIRMED' && (
                        <button
                          onClick={() => handleCancel(booking.id)}
                          disabled={cancellingId === booking.id}
                          className="px-3 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
                        >
                          {cancellingId === booking.id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pagination */}
            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-6">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="text-xs text-gray-500">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
