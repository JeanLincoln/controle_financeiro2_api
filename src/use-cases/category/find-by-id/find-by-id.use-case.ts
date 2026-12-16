import { Category } from "@domain/entities/category.entity";
import { CategoryRepository } from "@domain/repositories/category.repository";
import {
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

@Injectable()
export class FindCategoryByIdUseCase {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async execute({
    userId,
    categoryId: id
  }: {
    userId: number;
    categoryId: number;
  }): Promise<Category> {
    const results = await this.findAll({ userId, categoriesIds: [id] });
    return results[0];
  }

  async findAll({
    userId,
    categoriesIds: ids
  }: {
    userId: number;
    categoriesIds: number[];
  }): Promise<Category[]> {
    if (ids.length === 0) return [];

    const results = await this.categoryRepository.findByIds(ids);
    if (!results || results.length !== ids.length) {
      throw new NotFoundException({
        message: "Some categories were not found, please try again"
      });
    }

    if (results.some((result) => result.user.id !== userId)) {
      throw new ForbiddenException({
        message: "You are not allowed to access one or more of these categories"
      });
    }

    return results;
  }
}
