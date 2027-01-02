import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import {
  CommonPaginationParams,
  PaginatedResult
} from "@domain/entities/common/pagination.entity";
import {
  InstallmentGroupResult,
  TransactionRead,
  TransactionRepository,
  TransactionFindAllToUseCase
} from "@domain/repositories/transaction.repository";
import { Injectable, NotFoundException } from "@nestjs/common";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";

interface FindInstallmentGroupInput extends CommonPaginationParams {
  userId: number;
  groupId: number;
}

type FindInstallmentGroupResult = Pick<
  InstallmentGroupResult,
  "group" | "currentTotalAmount" | "remainingCount"
> &
  PaginatedResult<TransactionRead>;

@Injectable()
export class FindAllTransactionUseCase {
  constructor(
    private readonly transactionsRepository: TransactionRepository,
    private readonly paginationUseCase: PaginationUseCase,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase
  ) {}

  async execute({
    userId,
    queryParams
  }: {
    userId: number;
    queryParams: TransactionFindAllToUseCase;
  }): Promise<PaginatedResult<TransactionRead>> {
    const { page, limit, sortBy, sortOrder, ...filters } = queryParams;
    const { originId, categoryIds } = filters;

    await this.findCategoryByIdUseCase.findAll({
      userId,
      categoriesIds: categoryIds ?? []
    });

    if (originId != null) {
      await this.findOriginByIdUseCase.execute({ userId, originId });
    }

    const { paginationParams, repositoryParams, createPaginationResult } =
      await this.paginationUseCase.execute(page, limit);

    const allTransactions = await this.transactionsRepository.findAll({
      userId,
      queryParams: {
        ...repositoryParams,
        sortBy,
        sortOrder,
        ...filters
      }
    });

    const { data: transactions, total } = allTransactions;

    return createPaginationResult(transactions, paginationParams, total);
  }

  async findInstallmentGroup({
    userId,
    groupId,
    page,
    limit
  }: FindInstallmentGroupInput): Promise<FindInstallmentGroupResult> {
    const { repositoryParams, paginationParams, createPaginationResult } =
      await this.paginationUseCase.execute(page, limit);
    const result = await this.transactionsRepository.findInstallmentGroup({
      userId,
      groupId,
      skip: repositoryParams.skip,
      take: repositoryParams.take
    });
    if (!result) {
      throw new NotFoundException({
        message: "Parcelamento não encontrado."
      });
    }

    const { group, currentTotalAmount, remainingCount, data, total } = result;
    return {
      group,
      currentTotalAmount,
      remainingCount,
      ...createPaginationResult(data, paginationParams, total)
    };
  }
}
