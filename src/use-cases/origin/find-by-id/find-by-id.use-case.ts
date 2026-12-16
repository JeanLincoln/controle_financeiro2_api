import { Origin } from "@domain/entities/origin.entity";
import { OriginRepository } from "@domain/repositories/origin.repository";
import {
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

@Injectable()
export class FindOriginByIdUseCase {
  constructor(private readonly originRepository: OriginRepository) {}

  async execute({
    userId,
    originId
  }: {
    userId: number;
    originId: number;
  }): Promise<Origin> {
    const origin = await this.originRepository.findById(originId);
    if (!origin) {
      throw new NotFoundException({
        message: "This origin was not found, please try again"
      });
    }

    if (origin.user.id !== userId) {
      throw new ForbiddenException({
        message: "You are not allowed to access this origin"
      });
    }

    return origin;
  }
}
