import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { PaginatedResult } from "@domain/entities/common/pagination.entity";
import { SubCategory } from "@domain/entities/sub-category.entity";
import {
  SubCategoryFindAllToUseCase,
  SubCategoryRepository
} from "@domain/repositories/sub-category.repository";
import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";

@Injectable()
export class FindAllSubCategoryUseCase {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly paginationUseCase: PaginationUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute(
    userId: number,
    queryParams: SubCategoryFindAllToUseCase
  ): Promise<PaginatedResult<SubCategory>> {
    const { limit, page, sortBy, sortOrder, name, categoriesIds } = queryParams;

    await this.findCategoryByIdUseCase.findAll({
      userId,
      categoriesIds
    });

    const { paginationParams, repositoryParams, createPaginationResult } =
      await this.paginationUseCase.execute(page, limit);

    try {
      const paginatedSubCategories = await this.subCategoryRepository.findAll(
        userId,
        {
          ...repositoryParams,
          sortBy,
          sortOrder,
          name,
          categoriesIds
        }
      );

      const { data: subCategories, total } = paginatedSubCategories;

      return createPaginationResult(subCategories, paginationParams, total);
    } catch {
      throw new InternalServerErrorException({
        message: "Something went wrong while fetching sub-categories"
      });
    }
  }
}
