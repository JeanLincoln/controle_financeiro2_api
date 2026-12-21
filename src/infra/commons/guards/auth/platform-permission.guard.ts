import { PlatformPermission } from "@domain/entities/platform-permission";
import { UserRepository } from "@domain/repositories/user.repository";
import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";

export const RequirePlatformPermission =
  Reflector.createDecorator<PlatformPermission>();

@Injectable()
export class PlatformPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly userRepository: UserRepository
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const permission = this.reflector.get(
      RequirePlatformPermission,
      context.getHandler()
    );
    const permissions = await this.userRepository.findPlatformPermissions({
      userId: user.id
    });
    return permissions.includes(permission);
  }
}
