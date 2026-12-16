import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { OriginRepository } from "@domain/repositories/origin.repository";
import { BadRequestException, Injectable } from "@nestjs/common";

@Injectable()
export class DeleteOriginUseCase {
  constructor(
    private readonly originRepository: OriginRepository,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase
  ) {}

  async execute(userId: number, originId: number): Promise<void> {
    await this.findOriginByIdUseCase.execute({
      userId,
      originId
    });

    const hasTransactions =
      await this.originRepository.hasTransactions(originId);

    if (hasTransactions) {
      throw new BadRequestException({
        message:
          "This origin cannot be deleted because it is used by transactions"
      });
    }

    await this.originRepository.delete(originId);
  }
}
