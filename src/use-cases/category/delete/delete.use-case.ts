import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { CategoryRepository } from "@domain/repositories/category.repository";
import { UserRepository } from "@domain/repositories/user.repository";
import { Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class DeleteCategoryUseCase {
  constructor(
    private readonly categoryRepository: CategoryRepository,
    private readonly userRepository: UserRepository,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute(userId: number, id: number): Promise<void> {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundException({
        message: "User not found"
      });
    }

    await this.findCategoryByIdUseCase.execute({
      userId,
      categoryId: id
    });

    await this.categoryRepository.delete({ id, userId });
  }
}
