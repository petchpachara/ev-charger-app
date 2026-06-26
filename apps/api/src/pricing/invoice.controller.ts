import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../foundation/auth/guards/roles.guard';
import { Roles } from '../foundation/auth/decorators/roles.decorator';
import { CurrentUser } from '../foundation/auth/decorators/current-user.decorator';

@Controller('invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('EV_OWNER')
export class InvoiceController {
  constructor(private readonly paymentService: PaymentService) {}

  @Get(':id')
  async getInvoice(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.paymentService.getInvoice(id, user.userId);
  }
}
