import { Global, Module } from '@nestjs/common';

import { PAYMENT_PROVIDER } from './payment-provider.interface';
import { StubPaymentProvider } from './stub-payment-provider';

/**
 * Global payment module providing the PAYMENT_PROVIDER token.
 * Currently uses StubPaymentProvider — swap for a real provider implementation
 * (e.g. Omise, Stripe) when ready for production.
 */
@Global()
@Module({
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      useClass: StubPaymentProvider,
    },
  ],
  exports: [PAYMENT_PROVIDER],
})
export class PaymentModule {}
