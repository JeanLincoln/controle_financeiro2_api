import { User } from "@domain/entities/user.entity";
import { UserRepository } from "@domain/repositories/user.repository";

export class UserRepositoryStub implements UserRepository {
  async createWithPlatformUserRole(): Promise<void> {
    return Promise.resolve();
  }

  async findPlatformPermissions(): Promise<string[]> {
    return [];
  }

  async findById(): Promise<User> {
    return Promise.resolve({} as User);
  }

  async findByEmail(): Promise<User> {
    return Promise.resolve({} as User);
  }

  async findUserWithAllProps(): Promise<User | null> {
    return Promise.resolve(null);
  }

  async update(): Promise<void> {
    return Promise.resolve();
  }

  async delete(): Promise<void> {
    return Promise.resolve();
  }
}
