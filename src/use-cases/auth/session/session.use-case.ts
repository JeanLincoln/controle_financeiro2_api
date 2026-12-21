import { PlatformPermission } from "@domain/entities/platform-permission";
import {
  UserRepository,
  UserWithoutPassword
} from "@domain/repositories/user.repository";
import { Injectable } from "@nestjs/common";

export type UserSession = { id: number; permissions: string[] } & Partial<
  Omit<UserWithoutPassword, "id">
>;

@Injectable()
export class SessionUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute({ user }: { user: UserWithoutPassword }): Promise<UserSession> {
    const { id, firstName, lastName, email, birthDate, createdAt, updatedAt } =
      user;
    const permissions = await this.userRepository.findPlatformPermissions({
      userId: id
    });

    if (!permissions.includes(PlatformPermission.READ_OWN_PROFILE)) {
      return { id, permissions };
    }

    return {
      id,
      permissions,
      firstName,
      lastName,
      email,
      birthDate,
      createdAt,
      updatedAt
    };
  }
}
