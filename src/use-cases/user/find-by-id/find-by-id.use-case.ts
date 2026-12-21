import {
  UserRepository,
  UserWithoutPassword
} from "@domain/repositories/user.repository";
import {
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

@Injectable()
export class FindByIdUserUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute({
    actorId,
    userId
  }: {
    actorId: number;
    userId: number;
  }): Promise<UserWithoutPassword> {
    if (userId !== actorId) {
      throw new ForbiddenException();
    }

    const user = await this.userRepository.findById(actorId);

    if (!user) {
      throw new NotFoundException({
        message: "User not found"
      });
    }

    return user;
  }
}
