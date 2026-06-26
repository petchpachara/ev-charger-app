import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../foundation/auth';
import { ZodValidationPipe } from '../foundation/http';
import { WaitlistService } from './waitlist.service';
import { JoinWaitlistDto, JoinWaitlistDtoType } from './dto';

@Controller('waitlist')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('EV_OWNER')
export class WaitlistController {
  constructor(private readonly waitlistService: WaitlistService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async join(
    @Body(new ZodValidationPipe(JoinWaitlistDto)) dto: JoinWaitlistDtoType,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.waitlistService.join(dto, user.userId);
  }

  @Get('me')
  async listMine(
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.waitlistService.listUserEntries(user.userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async leave(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.waitlistService.leave(id, user.userId);
  }
}
