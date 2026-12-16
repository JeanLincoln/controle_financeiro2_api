import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { PaginatedResult } from "@domain/entities/common/pagination.entity";
import {
  SubCategoryRepository,
  SubCategoryOptionsToUseCaseParams,
  SubCategoryOption
} from "@domain/repositories/sub-category.repository";
import { Injectable } from "@nestjs/common";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";

@Injectable()
export class OptionsSubCategoryUseCase {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly paginationUseCase: PaginationUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute(
    userId: number,
    queryParams: SubCategoryOptionsToUseCaseParams
  ): Promise<PaginatedResult<SubCategoryOption>> {
    const { sortOrder, limit, page, search, categoriesIds } = queryParams;

    await this.findCategoryByIdUseCase.findAll({
      userId,
      categoriesIds: categoriesIds ?? []
    });

    const { paginationParams, repositoryParams, createPaginationResult } =
      await this.paginationUseCase.execute(page, limit);

    const paginatedSubCategoriesOptions =
      await this.subCategoryRepository.options(userId, {
        ...repositoryParams,
        sortOrder,
        search,
        categoriesIds
      });

    const { data: subCategoriesOptions, total } = paginatedSubCategoriesOptions;

    return createPaginationResult(
      subCategoriesOptions,
      paginationParams,
      total
    );
  }
}
