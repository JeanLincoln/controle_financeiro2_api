import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { Injectable } from "@nestjs/common";
import {
  OriginRepository,
  CreateOrUpdateAllOriginProps
} from "@domain/repositories/origin.repository";

@Injectable()
export class UpdateOriginUseCase {
  constructor(
    private readonly originRepository: OriginRepository,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase
  ) {}

  async execute(
    originId: number,
    userId: number,
    origin: CreateOrUpdateAllOriginProps
  ): Promise<void> {
    await this.findOriginByIdUseCase.execute({
      userId,
      originId
    });

    await this.originRepository.update(originId, userId, origin);
  }
}
