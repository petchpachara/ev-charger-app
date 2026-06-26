export interface ChargeRequest {
  amount: number; // in satang (smallest unit)
  currency: string; // "THB"
  referenceId: string; // idempotency key (e.g. session/payment ID)
  description: string;
  metadata?: Record<string, any>;
}

export interface ChargeResult {
  success: boolean;
  transactionId: string; // from provider
  referenceId: string;
  status: 'completed' | 'pending' | 'failed';
  errorCode?: string;
  errorMessage?: string;
}

export interface RefundRequest {
  transactionId: string;
  amount: number;
  reason: string;
}

export interface RefundResult {
  success: boolean;
  refundId: string;
  status: 'completed' | 'pending' | 'failed';
  errorCode?: string;
  errorMessage?: string;
}

export interface WebhookPayload {
  type: string;
  data: Record<string, any>;
  signature: string;
}

export interface PaymentProvider {
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(request: RefundRequest): Promise<RefundResult>;
  verifyWebhook(payload: WebhookPayload, secret: string): boolean;
}

export const PAYMENT_PROVIDER = 'PAYMENT_PROVIDER';
