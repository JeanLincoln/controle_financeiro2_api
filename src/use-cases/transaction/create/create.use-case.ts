import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import { createHash } from "node:crypto";
import {
  CreateTransactionData,
  CreateTransactionFields,
  CreateTransactionParams,
  InstallmentCreateResult,
  TransactionCreationConflictError,
  TransactionCreationRequest,
  ScheduledInstallment,
  TransactionDuplicateConfirmationError,
  TransactionRelationIds,
  TransactionRelations,
  TransactionRepository
} from "@domain/repositories/transaction.repository";
import {
  BadRequestException,
  ConflictException,
  Injectable
} from "@nestjs/common";
import { installmentSchedule } from "@utils/transaction/installment-schedule";

interface CreateTransactionInput {
  userId: number;
  relationIds: TransactionRelationIds;
  input: CreateTransactionData;
}

interface CreateTransactionInstallmentsParams extends CreateTransactionParams {
  count: number;
}

interface BuildInstallmentScheduleParams {
  amount: number;
  transactionDate: Date;
  count: number;
}

interface BuildCreationRequestParams {
  data: CreateTransactionFields;
  relations: TransactionRelations;
  key: string;
  confirmDuplicate?: boolean;
  count?: number;
}

@Injectable()
export class CreateTransactionUseCase {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase,
    private readonly findSubCategoryByIdUseCase: FindSubCategoryByIdUseCase
  ) {}

  async execute({
    userId,
    relationIds,
    input
  }: CreateTransactionInput): Promise<InstallmentCreateResult | void> {
    const { originId, categoriesIds, subCategoriesIds } = relationIds;
    const origin = await this.findOriginByIdUseCase.execute({
      userId,
      originId
    });

    const categories = await this.findCategoryByIdUseCase.findAll({
      userId,
      categoriesIds
    });

    const subCategories = await this.findSubCategoryByIdUseCase.findAll({
      userId,
      subCategoriesIds
    });

    const relations = { origin, categories, subCategories };
    const { idempotencyKey, installments, confirmDuplicate, ...data } = input;

    try {
      const request = this.buildCreationRequest({
        data,
        relations,
        key: idempotencyKey,
        confirmDuplicate,
        count: installments?.count
      });
      if (installments) {
        return await this.createInstallments({
          userId,
          relations,
          data,
          request,
          count: installments.count
        });
      }

      await this.transactionRepository.create({
        userId,
        relations,
        data,
        request
      });
    } catch (error) {
      this.handleCreationError({ error });
    }
  }

  private async createInstallments({
    userId,
    relations,
    data,
    request,
    count
  }: CreateTransactionInstallmentsParams): Promise<InstallmentCreateResult> {
    const schedule = this.buildInstallmentSchedule({
      amount: data.amount,
      transactionDate: data.transactionDate,
      count
    });

    return this.transactionRepository.createInstallments({
      userId,
      relations,
      data,
      request,
      schedule
    });
  }

  private buildInstallmentSchedule({
    amount,
    transactionDate,
    count
  }: BuildInstallmentScheduleParams): ScheduledInstallment[] {
    try {
      return installmentSchedule({
        total: amount,
        count,
        firstDate: transactionDate.toISOString().slice(0, 10)
      });
    } catch (error) {
      throw new BadRequestException({ message: (error as Error).message });
    }
  }

  private handleCreationError({ error }: { error: unknown }): never {
    if (error instanceof TransactionDuplicateConfirmationError) {
      throw new ConflictException({
        message: error.message,
        code: error.code
      });
    }
    if (error instanceof TransactionCreationConflictError) {
      throw new ConflictException({ message: error.message });
    }
    throw error;
  }

  private buildCreationRequest({
    data,
    relations,
    key,
    confirmDuplicate,
    count
  }: BuildCreationRequestParams): TransactionCreationRequest {
    const { origin, categories, subCategories } = relations;
    const payload = {
      name: data.name,
      description: data.description ?? null,
      type: data.type,
      amount: data.amount,
      transactionDate: data.transactionDate.toISOString(),
      installmentsCount: count ?? null,
      originId: origin.id,
      categoriesIds: categories.map(({ id }) => id).sort((a, b) => a - b),
      subCategoriesIds: subCategories.map(({ id }) => id).sort((a, b) => a - b)
    };
    const payloadHash = createHash("sha256")
      .update(JSON.stringify(payload))
      .digest("hex");
    return { key, payloadHash, confirmDuplicate };
  }
}
