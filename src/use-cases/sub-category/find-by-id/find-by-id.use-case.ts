import { SubCategory } from "@domain/entities/sub-category.entity";
import { SubCategoryRepository } from "@domain/repositories/sub-category.repository";
import {
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";

interface FindSubCategoryByIdInput {
  userId: number;
  categoryId: number;
  subCategoryId: number;
}

@Injectable()
export class FindSubCategoryByIdUseCase {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute({
    userId,
    categoryId,
    subCategoryId
  }: FindSubCategoryByIdInput): Promise<SubCategory> {
    await this.findCategoryByIdUseCase.execute({
      userId,
      categoryId
    });

    const [subCategory] = await this.findAll({
      userId,
      subCategoriesIds: [subCategoryId]
    });
    if (subCategory.category.id !== categoryId) {
      throw new NotFoundException({
        message: "Some sub-categories were not found, please try again"
      });
    }
    return subCategory;
  }

  async findAll({
    userId,
    subCategoriesIds: ids
  }: {
    userId: number;
    subCategoriesIds: number[];
  }): Promise<SubCategory[]> {
    if (ids.length === 0) return [];

    const results = await this.subCategoryRepository.findByIds(ids);
    if (!results || results.length !== ids.length) {
      throw new NotFoundException({
        message: "Some sub-categories were not found, please try again"
      });
    }

    if (results.some((result) => result.category.user.id !== userId)) {
      throw new ForbiddenException({
        message:
          "You are not allowed to access one or more of these sub-categories"
      });
    }

    return results;
  }
}
