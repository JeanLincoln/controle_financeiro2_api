import {
  CreateOrUpdateAllSubCategoryProps,
  SubCategoryRepository
} from "@domain/repositories/sub-category.repository";
import { Injectable } from "@nestjs/common";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";

@Injectable()
export class CreateSubCategoryUseCase {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute(
    userId: number,
    categoryId: number,
    subCategory: CreateOrUpdateAllSubCategoryProps
  ) {
    await this.findCategoryByIdUseCase.execute({
      userId,
      categoryId
    });

    await this.subCategoryRepository.create(categoryId, subCategory);
  }
}
