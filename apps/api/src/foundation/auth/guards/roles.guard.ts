import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { ForbiddenError } from '../../http/app-error';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { userId: string; roles: string[] };

    if (!user || !user.roles) {
      throw new ForbiddenError('Access denied', 'AUTH_FORBIDDEN');
    }

    const hasRole = requiredRoles.some((role) => user.roles.includes(role));
    if (!hasRole) {
      throw new ForbiddenError('Insufficient role', 'AUTH_INSUFFICIENT_ROLE');
    }

    // Operator-station scope check
    if (user.roles.includes('STATION_OPERATOR')) {
      const stationId =
        request.params?.stationId ||
        request.body?.stationId ||
        request.query?.stationId;

      if (stationId) {
        const hasAccess = await this.checkOperatorStationScope(
          user.userId,
          stationId,
        );
        if (!hasAccess) {
          throw new ForbiddenError(
            'No access to this station',
            'AUTH_STATION_SCOPE_DENIED',
          );
        }
      }
    }

    return true;
  }

  private async checkOperatorStationScope(
    userId: string,
    stationId: string,
  ): Promise<boolean> {
    const entry = await this.prisma.operatorStation.findFirst({
      where: { userId, stationId },
    });
    return !!entry;
  }
}
