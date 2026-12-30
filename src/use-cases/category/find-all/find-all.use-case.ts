import {
  CommonPaginationParams,
  PaginatedResult
} from "@domain/entities/common/pagination.entity";
import {
  CategoriesSearchField,
  CategoryRepository,
  CategoryTreeNode
} from "@domain/repositories/category.repository";
import { Injectable } from "@nestjs/common";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";

@Injectable()
export class FindAllCategoryUseCase {
  constructor(
    private readonly categoryRepository: CategoryRepository,
    private readonly paginationUseCase: PaginationUseCase
  ) {}

  async execute({
    userId,
    search,
    page,
    limit
  }: CommonPaginationParams &
    CategoriesSearchField & { userId: number }): Promise<
    PaginatedResult<CategoryTreeNode> & { ancestors: CategoryTreeNode[] }
  > {
    const { paginationParams, repositoryParams, createPaginationResult } =
      await this.paginationUseCase.execute(page, limit);
    const { data, total, ancestors } = await this.categoryRepository.findAll({
      ...repositoryParams,
      userId,
      search
    });

    return {
      ...createPaginationResult(data, paginationParams, total),
      ancestors
    };
  }
}
