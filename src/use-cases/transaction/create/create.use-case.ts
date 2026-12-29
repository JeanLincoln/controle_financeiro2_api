import { FindCategoryByIdUseCase } from "@use-cases/category/find-by-id/find-by-id.use-case";
import { FindPaymentMethodByIdUseCase } from "@use-cases/payment-method/find-by-id/find-by-id.use-case";
import { FindOriginByIdUseCase } from "@use-cases/origin/find-by-id/find-by-id.use-case";
import { FindSubCategoryByIdUseCase } from "@use-cases/sub-category/find-by-id/find-by-id.use-case";
import {
  FinancialCommandConflictError,
  FinancialCommandRequest
} from "@domain/repositories/financial-command-receipt";
import {
  CreateTransactionData,
  CreateOrUpdateAllTransactionProps,
  CreateTransactionParams,
  InstallmentCreateResult,
  ScheduledInstallment,
  TransactionDuplicateConfirmationError,
  TransactionRelationIds,
  TransactionRelations,
  TransactionRepository,
  TransactionWriteError
} from "@domain/repositories/transaction.repository";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { installmentSchedule } from "@utils/transaction/installment-schedule";

interface CreateTransactionInput {
  userId: number;
  relationIds: TransactionRelationIds & { paymentMethodId: number };
  input: CreateTransactionData;
}

interface PersistTransactionCreationParams extends CreateTransactionParams {
  installments?: CreateTransactionData["installments"];
}

interface BuildInstallmentScheduleParams {
  amount: number;
  transactionDate: Date;
  count: number;
}

interface BuildCreationRequestParams {
  paymentMethodId: number;
  data: CreateOrUpdateAllTransactionProps;
  relations: TransactionRelations;
  key: string;
  count?: number;
}

@Injectable()
export class CreateTransactionUseCase {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly findOriginByIdUseCase: FindOriginByIdUseCase,
    private readonly findCategoryByIdUseCase: FindCategoryByIdUseCase,
    private readonly findSubCategoryByIdUseCase: FindSubCategoryByIdUseCase,
    private readonly findPaymentMethodByIdUseCase: FindPaymentMethodByIdUseCase
  ) {}

  async execute({
    userId,
    relationIds,
    input
  }: CreateTransactionInput): Promise<InstallmentCreateResult | void> {
    const { originId, paymentMethodId, categoriesIds, subCategoriesIds } =
      relationIds;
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

    await this.findPaymentMethodByIdUseCase.execute({
      userId,
      paymentMethodId
    });
    const relations = { origin, categories, subCategories };
    const { idempotencyKey, installments, confirmDuplicate, ...data } = input;

    try {
      const request = this.buildCreationRequest({
        paymentMethodId,
        data,
        relations,
        key: idempotencyKey,
        count: installments?.count
      });
      return await this.persistCreation({
        userId,
        paymentMethodId,
        relations,
        data,
        request,
        confirmDuplicate,
        installments
      });
    } catch (error) {
      this.handleCreationError({ error });
    }
  }

  private async persistCreation({
    installments,
    ...params
  }: PersistTransactionCreationParams): Promise<InstallmentCreateResult | void> {
    if (!installments) {
      return this.transactionRepository.create(params);
    }

    const { data } = params;
    const schedule = this.buildInstallmentSchedule({
      amount: data.amount,
      transactionDate: data.transactionDate,
      count: installments.count
    });

    return this.transactionRepository.createInstallments({
      ...params,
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
    if (error instanceof FinancialCommandConflictError) {
      throw new ConflictException({ message: error.message });
    }
    if (!(error instanceof TransactionWriteError)) {
      throw error;
    }
    if (error.kind === "notFound") {
      throw new NotFoundException({ message: error.message });
    }
    throw new BadRequestException({ message: error.message });
  }

  private buildCreationRequest({
    paymentMethodId,
    data,
    relations,
    key,
    count
  }: BuildCreationRequestParams): FinancialCommandRequest {
    const { origin, categories, subCategories } = relations;
    const payload = {
      name: data.name,
      description: data.description ?? null,
      type: data.type,
      amount: data.amount,
      transactionDate: data.transactionDate.toISOString(),
      installmentsCount: count ?? null,
      originId: origin.id,
      paymentMethodId,
      categoriesIds: categories.map(({ id }) => id).sort((a, b) => a - b),
      subCategoriesIds: subCategories.map(({ id }) => id).sort((a, b) => a - b)
    };
    return { key, normalizedPayload: JSON.stringify(payload) };
  }
}
