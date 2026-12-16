import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";
import {
  amountInCents,
  calendarDate
} from "@utils/transaction/installment-schedule";
import {
  CreateOrUpdateAllTransactionProps,
  InstallmentRepositoryError,
  InstallmentScope,
  InstallmentUpdateOptions,
  TransactionRelationIds,
  UpdateInstallmentsParams,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import {
  BadRequestException,
  Injectable,
  NotFoundException
} from "@nestjs/common";

interface UpdateTransactionInput {
  userId: number;
  transactionId: number;
  relationIds: TransactionRelationIds;
  data: CreateOrUpdateAllTransactionProps;
  options?: InstallmentUpdateOptions;
}

@Injectable()
export class UpdateTransactionUseCase {
  constructor(
    private readonly transactionsRepository: TransactionRepository,
    private readonly findTransactionByIdUseCase: FindTransactionByIdUseCase,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase,
    private readonly findSubCategoryByIdUseCase: FindSubCategoryByIdUseCase
  ) {}

  async execute({
    userId,
    transactionId,
    relationIds,
    data,
    options = { scope: InstallmentScope.SINGLE }
  }: UpdateTransactionInput): Promise<void> {
    const { originId, categoriesIds, subCategoriesIds } = relationIds;
    const transaction = await this.findTransactionByIdUseCase.execute({
      userId,
      transactionId
    });

    const categories = await this.findCategoryByIdUseCase.findAll({
      userId,
      categoriesIds
    });

    const subCategories = await this.findSubCategoryByIdUseCase.findAll({
      userId,
      subCategoriesIds
    });

    const origin = await this.findOriginByIdUseCase.execute({
      userId,
      originId
    });

    const update = {
      userId,
      transaction,
      relations: { origin, categories, subCategories },
      data
    };

    if (transaction.installmentGroupId != null) {
      return this.updateInstallments({ ...update, options });
    }

    await this.transactionsRepository.update(update);
  }

  private async updateInstallments(
    params: UpdateInstallmentsParams
  ): Promise<void> {
    const { options, data } = params;

    try {
      this.validateInstallmentUpdate({ options, data });
    } catch {
      throw new BadRequestException({
        message: "Valor ou data inválidos."
      });
    }

    try {
      await this.transactionsRepository.updateInstallments(params);
    } catch (error) {
      if (!(error instanceof InstallmentRepositoryError)) throw error;
      if (error.kind === "notFound")
        throw new NotFoundException({ message: error.message });
      throw new BadRequestException({ message: error.message });
    }
  }

  private validateInstallmentUpdate({
    options,
    data
  }: {
    options: InstallmentUpdateOptions;
    data: CreateOrUpdateAllTransactionProps;
  }): void {
    const single = options.scope === InstallmentScope.SINGLE;
    if (single || options.changeAmount) amountInCents({ amount: data.amount });
    if (single || options.changeDate) {
      calendarDate({ value: data.transactionDate.toISOString().slice(0, 10) });
    }
  }
}
