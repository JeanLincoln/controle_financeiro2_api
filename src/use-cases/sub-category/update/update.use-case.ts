import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import {
  CreateOrUpdateAllSubCategoryProps,
  SubCategoryRepository
} from "@domain/repositories/sub-category.repository";
import { Injectable } from "@nestjs/common";
import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";

@Injectable()
export class UpdateSubCategoryUseCase {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly findSubCategoryByIdUseCase: FindSubCategoryByIdUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute(
    userId: number,
    destinationCategoryId: number,
    subCategoryId: number,
    data: CreateOrUpdateAllSubCategoryProps
  ) {
    await this.findCategoryByIdUseCase.execute({
      userId,
      categoryId: destinationCategoryId
    });
    await this.findSubCategoryByIdUseCase.findAll({
      userId,
      subCategoriesIds: [subCategoryId]
    });

    return this.subCategoryRepository.update(
      subCategoryId,
      destinationCategoryId,
      data
    );
  }
}
