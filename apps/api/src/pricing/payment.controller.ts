import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../foundation/auth/guards/roles.guard';
import { Roles } from '../foundation/auth/decorators/roles.decorator';
import { CurrentUser } from '../foundation/auth/decorators/current-user.decorator';

@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('EV_OWNER')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Get('me')
  async getMyPayments(
    @CurrentUser() user: { userId: string; roles: string[] },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) || 1 : 1;
    const limitNum = limit
      ? Math.min(parseInt(limit, 10) || 20, 100)
      : 20;

    return this.paymentService.getPaymentHistory(
      user.userId,
      pageNum,
      limitNum,
    );
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.OK)
  async retryPayment(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.paymentService.retryPayment(id, user.userId);
  }
}
