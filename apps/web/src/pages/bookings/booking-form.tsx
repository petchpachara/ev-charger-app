import { useState, useMemo, useEffect } from 'react';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, Booking, CreateBookingRequest } from '../../types';

interface BookingFormProps {
  connectorId: string;
  connectorLabel: string;
  onClose: () => void;
  onSuccess: (booking: Booking) => void;
}

const MAX_SLOTS = 3;

interface Slot {
  time: Date;
  label: string; // time range e.g. "14:00-14:30"
}

interface BusyRange {
  startTime: string;
  endTime: string;
}

/** Generate all 48 thirty-minute slots for TODAY (00:00 → 23:30). */
function generateTodaySlots(): Slot[] {
  const slots: Slot[] = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);

  for (let i = 0; i < 48; i++) {
    const start = new Date(base.getTime() + i * 30 * 60 * 1000);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const startH = String(start.getHours()).padStart(2, '0');
    const startM = String(start.getMinutes()).padStart(2, '0');
    const endH = String(end.getHours() % 24).padStart(2, '0');
    const endM = String(end.getMinutes()).padStart(2, '0');
    slots.push({
      time: start,
      label: `${startH}:${startM}-${endH}:${endM}`,
    });
  }

  return slots;
}

export function BookingForm({ connectorId, connectorLabel, onClose, onSuccess }: BookingFormProps) {
  // selectedIndices holds the set of chosen consecutive slot indices
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Booking | null>(null);
  const [busyRanges, setBusyRanges] = useState<BusyRange[]>([]);

  const slots = useMemo(() => generateTodaySlots(), []);

  // Fetch busy slots for this connector
  useEffect(() => {
    let cancelled = false;
    async function fetchBusy() {
      try {
        const res = await apiClient.get<ApiResponse<{ busy: BusyRange[] }>>(
          `/bookings/connector/${connectorId}/busy`,
        );
        if (!cancelled) setBusyRanges(res.data.busy);
      } catch {
        // non-critical
      }
    }
    fetchBusy();
    return () => {
      cancelled = true;
    };
  }, [connectorId]);

  // Determine which slot indices are busy (overlap an existing booking/session)
  const busySlotIndices = useMemo(() => {
    const set = new Set<number>();
    slots.forEach((slot, index) => {
      const slotStart = slot.time.getTime();
      const slotEnd = slotStart + 30 * 60 * 1000;
      for (const b of busyRanges) {
        const bStart = new Date(b.startTime).getTime();
        const bEnd = new Date(b.endTime).getTime();
        if (slotStart < bEnd && slotEnd > bStart) {
          set.add(index);
          break;
        }
      }
    });
    return set;
  }, [slots, busyRanges]);

  // Slots whose end time is already in the past (or currently in progress) → not bookable
  const pastSlotIndices = useMemo(() => {
    const now = Date.now();
    const set = new Set<number>();
    slots.forEach((slot, index) => {
      const slotEnd = slot.time.getTime() + 30 * 60 * 1000;
      if (slotEnd <= now + 1) set.add(index); // slot already ended
      else if (slot.time.getTime() <= now) set.add(index); // slot in progress
    });
    return set;
  }, [slots]);

  const isDisabledSlot = (index: number) =>
    busySlotIndices.has(index) || pastSlotIndices.has(index);

  /**
   * Selection rules:
   * - Click an unselected slot adjacent to the current range → extend (up to MAX_SLOTS).
   * - Click a slot far from the range or when nothing selected → start fresh.
   * - Click an end slot of the range → shrink it.
   */
  function handleSlotClick(index: number) {
    setError(null);

    if (isDisabledSlot(index)) return; // cannot select past or busy slots

    if (selectedIndices.length === 0) {
      setSelectedIndices([index]);
      return;
    }

    const min = Math.min(...selectedIndices);
    const max = Math.max(...selectedIndices);

    // Toggle off if clicking an endpoint
    if (index === min && selectedIndices.length > 1) {
      setSelectedIndices(selectedIndices.filter((i) => i !== min));
      return;
    }
    if (index === max && selectedIndices.length > 1) {
      setSelectedIndices(selectedIndices.filter((i) => i !== max));
      return;
    }
    if (index === min && selectedIndices.length === 1) {
      setSelectedIndices([]); // deselect single
      return;
    }

    // Extend right
    if (index === max + 1) {
      if (selectedIndices.length >= MAX_SLOTS) {
        setError(`สามารถจองได้สูงสุด ${MAX_SLOTS} ช่วงเวลา (1.5 ชั่วโมง)`);
        return;
      }
      setSelectedIndices([...selectedIndices, index].sort((a, b) => a - b));
      return;
    }

    // Extend left
    if (index === min - 1) {
      if (selectedIndices.length >= MAX_SLOTS) {
        setError(`สามารถจองได้สูงสุด ${MAX_SLOTS} ช่วงเวลา (1.5 ชั่วโมง)`);
        return;
      }
      setSelectedIndices([index, ...selectedIndices].sort((a, b) => a - b));
      return;
    }

    // Non-adjacent click → start a new selection
    setSelectedIndices([index]);
  }

  const rangeLabel = useMemo(() => {
    if (selectedIndices.length === 0) return null;
    const min = Math.min(...selectedIndices);
    const max = Math.max(...selectedIndices);
    const startStr = slots[min].label.split('-')[0];
    const endStr = slots[max].label.split('-')[1];
    return `${startStr} - ${endStr} (${selectedIndices.length * 30} นาที)`;
  }, [selectedIndices, slots]);

  async function handleSubmit() {
    if (selectedIndices.length === 0) return;

    setLoading(true);
    setError(null);

    const startIndex = Math.min(...selectedIndices);
    const startSlot = slots[startIndex].time.toISOString();

    try {
      const response = await apiClient.post<ApiResponse<Booking>>('/bookings', {
        connectorId,
        startSlot,
        slotCount: selectedIndices.length,
      } satisfies CreateBookingRequest);

      setSuccess(response.data);
      setTimeout(() => onSuccess(response.data), 2000);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to create booking. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="p-4 space-y-4">
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
          <div className="text-2xl mb-2">✓</div>
          <h4 className="text-sm font-semibold text-green-800">Booking Confirmed</h4>
          <p className="text-xs text-green-600 mt-1">
            {new Date(success.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            {' – '}
            {new Date(success.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Book Connector</h3>
          <p className="text-xs text-gray-500 mt-0.5">{connectorLabel}</p>
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-lg"
          aria-label="Close booking form"
        >
          ✕
        </button>
      </div>

      {/* Slot Grid */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <p className="text-xs text-gray-500">
          เลือกช่วงเวลา (วันนี้เท่านั้น) — สูงสุด {MAX_SLOTS} ช่วงติดกัน
        </p>

        {slots.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            ไม่มีช่วงเวลาว่างสำหรับวันนี้แล้ว
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {slots.map((slot, index) => {
              const isSelected = selectedIndices.includes(index);
              const isBusy = isDisabledSlot(index);
              return (
                <button
                  key={index}
                  onClick={() => handleSlotClick(index)}
                  disabled={isBusy}
                  className={`px-2 py-2 text-xs font-medium rounded-md border transition-colors ${
                    isBusy
                      ? 'bg-gray-100 text-gray-300 border-gray-100 cursor-not-allowed line-through'
                      : isSelected
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                  }`}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary + Submit */}
      <div className="p-4 border-t border-gray-200 space-y-3">
        {rangeLabel && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
            <p className="text-xs font-medium text-blue-700">เวลาที่เลือก: {rangeLabel}</p>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <p className="text-xs text-red-700">{error}</p>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={selectedIndices.length === 0 || loading}
          className={`w-full px-4 py-2.5 text-sm font-medium text-white rounded-lg transition-colors ${
            selectedIndices.length === 0 || loading
              ? 'bg-blue-300 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {loading ? 'Booking...' : 'Confirm Booking'}
        </button>
      </div>
    </div>
  );
}
