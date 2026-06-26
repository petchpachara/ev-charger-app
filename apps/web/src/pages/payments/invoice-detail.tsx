import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiClient, ApiError } from '../../api/client';
import type { ApiResponse, Invoice } from '../../types';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    async function fetchInvoice() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.get<ApiResponse<Invoice>>(`/invoices/${id}`);
        setInvoice(res.data);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Failed to load invoice');
        }
      } finally {
        setLoading(false);
      }
    }

    fetchInvoice();
  }, [id]);

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-gray-500">Loading invoice...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
        <Link to="/payments" className="text-sm text-blue-600 hover:text-blue-800">
          ← Back to Payments
        </Link>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-gray-500">Invoice not found</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-2xl mx-auto">
        {/* Back link */}
        <Link
          to="/payments"
          className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 mb-4"
        >
          ← Back to Payments
        </Link>

        {/* Invoice header */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h1 className="text-lg font-bold text-gray-900">Invoice</h1>
              <p className="text-sm text-gray-500 mt-1">#{invoice.invoiceNumber}</p>
            </div>
            <p className="text-sm text-gray-500">
              Issued: {formatDate(invoice.issuedAt)}
            </p>
          </div>

          {/* Session details */}
          <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
            <div>
              <p className="text-xs text-gray-500">Energy Consumed</p>
              <p className="text-sm font-medium text-gray-900">
                {invoice.energyKwh.toFixed(2)} kWh
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Duration</p>
              <p className="text-sm font-medium text-gray-900">
                {invoice.durationMinutes.toFixed(0)} minutes
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Rate</p>
              <p className="text-sm font-medium text-gray-900">
                {invoice.ratePerKwh.toFixed(2)} ฿/kWh
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Payment ID</p>
              <p className="text-sm font-medium text-gray-900 truncate" title={invoice.paymentId}>
                {invoice.paymentId.slice(0, 8)}...
              </p>
            </div>
          </div>

          {/* Cost breakdown */}
          <div className="border-t border-gray-200 pt-4">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">Cost Breakdown</h2>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">
                  Energy ({invoice.energyKwh.toFixed(2)} kWh × {invoice.ratePerKwh.toFixed(2)} ฿/kWh)
                </span>
                <span className="text-gray-900 font-medium">
                  {invoice.energyCost.toFixed(2)} ฿
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Idle Fee</span>
                <span className="text-gray-900 font-medium">
                  {invoice.idleFee.toFixed(2)} ฿
                </span>
              </div>
              <div className="border-t border-gray-200 pt-2 mt-2">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-gray-900">Total</span>
                  <span className="font-bold text-gray-900 text-base">
                    {invoice.totalAmount.toFixed(2)} ฿
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
