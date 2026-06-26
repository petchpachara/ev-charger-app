import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

import {
  ChargeRequest,
  ChargeResult,
  PaymentProvider,
  RefundRequest,
  RefundResult,
  WebhookPayload,
} from './payment-provider.interface';

const SIMULATED_DELAY_MS = 100;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Stub implementation of PaymentProvider for development/testing.
 * Always succeeds with mock data and artificial network delay.
 */
@Injectable()
export class StubPaymentProvider implements PaymentProvider {
  private readonly logger = new Logger(StubPaymentProvider.name);

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    this.logger.log(
      `[STUB] charge called: amount=${request.amount} ${request.currency}, ref=${request.referenceId}`,
    );

    await delay(SIMULATED_DELAY_MS);

    return {
      success: true,
      transactionId: uuidv4(),
      referenceId: request.referenceId,
      status: 'completed',
    };
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    this.logger.log(
      `[STUB] refund called: txn=${request.transactionId}, amount=${request.amount}, reason=${request.reason}`,
    );

    await delay(SIMULATED_DELAY_MS);

    return {
      success: true,
      refundId: uuidv4(),
      status: 'completed',
    };
  }

  verifyWebhook(_payload: WebhookPayload, _secret: string): boolean {
    this.logger.log('[STUB] verifyWebhook called — always returns true');
    return true;
  }
}
