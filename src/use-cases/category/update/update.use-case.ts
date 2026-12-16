import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import {
  CategoryRepository,
  CreateOrUpdateAllCategoryProps
} from "@domain/repositories/category.repository";
import { UserRepository } from "@domain/repositories/user.repository";
import { Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class UpdateCategoryUseCase {
  constructor(
    private readonly categoryRepository: CategoryRepository,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase,
    private readonly userRepository: UserRepository
  ) {}

  async execute(
    userId: number,
    id: number,
    category: CreateOrUpdateAllCategoryProps
  ): Promise<void> {
    const userFound = await this.userRepository.findById(userId);

    if (!userFound) {
      throw new NotFoundException({
        message: "User not found"
      });
    }

    await this.findCategoryByIdUseCase.execute({
      userId,
      categoryId: id
    });

    return this.categoryRepository.update(id, userId, category);
  }
}
