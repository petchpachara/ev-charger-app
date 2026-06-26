import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, Payment, PaymentListResponse, PaymentStatus } from '../../types';

const STATUS_BADGE: Record<PaymentStatus, { label: string; className: string }> = {
  COMPLETED: { label: 'Completed', className: 'bg-green-100 text-green-700' },
  PENDING: { label: 'Pending', className: 'bg-yellow-100 text-yellow-700' },
  FAILED: { label: 'Failed', className: 'bg-red-100 text-red-700' },
};

export function PaymentHistoryPage() {
  const navigate = useNavigate();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const limit = 10;

  async function fetchPayments(p: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<ApiResponse<PaymentListResponse>>(
        `/payments/me?page=${p}&limit=${limit}`,
      );
      setPayments(res.data.items);
      setTotalPages(res.data.meta.totalPages);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to load payment history');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPayments(page);
  }, [page]);

  async function handleRetry(paymentId: string) {
    setRetryingId(paymentId);
    try {
      const res = await apiClient.post<ApiResponse<Payment>>(`/payments/${paymentId}/retry`);
      setPayments((prev) =>
        prev.map((p) => (p.id === paymentId ? res.data : p)),
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Retry failed');
      }
    } finally {
      setRetryingId(null);
    }
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function getInvoiceId(payment: Payment): string | null {
    return payment.invoices && payment.invoices.length > 0 ? payment.invoices[0].id : null;
  }

  function handleRowClick(payment: Payment) {
    const invoiceId = getInvoiceId(payment);
    if (invoiceId) {
      navigate(`/invoices/${invoiceId}`);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-xl font-bold text-gray-900 mb-6">Payment History</h1>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-4">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-sm text-gray-500">Loading payments...</p>
          </div>
        ) : payments.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No payments yet</p>
          </div>
        ) : (
          <>
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-600">Amount</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {payments.map((payment) => {
                    const badge = STATUS_BADGE[payment.status];
                    const invoiceId = getInvoiceId(payment);
                    const clickable = invoiceId !== null;
                    return (
                      <tr
                        key={payment.id}
                        onClick={() => handleRowClick(payment)}
                        className={
                          clickable
                            ? 'cursor-pointer hover:bg-gray-50 transition-colors'
                            : ''
                        }
                      >
                        {/* Amount (+ date subtext) */}
                        <td className="px-4 py-3 align-middle">
                          <p className="font-semibold text-gray-900">
                            ฿{payment.amount.toFixed(2)}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {formatDate(payment.createdAt)}
                          </p>
                        </td>

                        {/* Status (+ retry for failed, chevron when navigable) */}
                        <td className="px-4 py-3 align-middle">
                          <div className="flex items-center justify-end gap-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>

                            {payment.status === 'FAILED' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRetry(payment.id);
                                }}
                                disabled={retryingId === payment.id}
                                className={`text-xs font-medium px-3 py-1 rounded-lg transition-colors ${
                                  retryingId === payment.id
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                    : 'bg-red-50 text-red-600 hover:bg-red-100'
                                }`}
                              >
                                {retryingId === payment.id ? 'Retrying...' : 'Retry'}
                              </button>
                            )}

                            {clickable && (
                              <span className="text-gray-300" aria-hidden="true">
                                ›
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-4">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-600">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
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
