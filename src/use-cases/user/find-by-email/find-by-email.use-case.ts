import {
  UserRepository,
  UserWithoutRelations
} from "@domain/repositories/user.repository";
import { Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class FindByEmailUserUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute(email: string): Promise<UserWithoutRelations> {
    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      throw new NotFoundException({ message: "User not found" });
    }

    return user;
  }
}
