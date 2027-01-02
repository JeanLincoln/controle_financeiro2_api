import { TransactionInstallmentGroup } from "@domain/entities/transaction-installment-group.entity";
import { Category } from "@domain/entities/category.entity";
import { Origin } from "@domain/entities/origin.entity";
import {
  RepositoryToPaginationReturn,
  CommonPaginationParams,
  RepositoryPaginationParams
} from "@domain/entities/common/pagination.entity";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import { SortParams } from "@domain/entities/common/sort.entity";
import { FinancialCommandRequest } from "./financial-command-receipt";
import { CategoryTreeNode } from "./category.repository";

export const MAX_TRANSACTION_ID = 2_147_483_647;
export const DUPLICATE_TRANSACTION_WINDOW_SECONDS = 60;

export type BaseTransaction = Omit<
  Transaction,
  | "user"
  | "origin"
  | "paymentMethod"
  | "paymentMethodId"
  | "categories"
  | "subCategories"
  | "userId"
  | "installmentGroup"
  | "installmentGroupId"
  | "installmentNumber"
>;

export type CreateOrUpdateAllTransactionProps = Omit<
  BaseTransaction,
  "id" | "createdAt" | "updatedAt" | "description"
> & { description?: string | null };

export type TransactionsFields = keyof Transaction;

export type TransactionsFieldsEnum = {
  [K in TransactionsFields]: K;
};

export enum TransactionsSortableFieldsEnum {
  name = "name",
  description = "description",
  type = "type",
  amount = "amount",
  transactionDate = "transactionDate",
  createdAt = "createdAt",
  updatedAt = "updatedAt",
  originName = "origin.name"
}

export type TransactionFindAllFilters = {
  name?: string;
  description?: string;
  type?: TransactionType;
  amount?: number;
  transactionDate?: Date;
  createdAt?: Date;
  updatedAt?: Date;
  originId?: number;
  categoryIds?: number[];
};

export type TransactionFindAllToUseCase = CommonPaginationParams &
  SortParams<TransactionsSortableFieldsEnum> &
  TransactionFindAllFilters;

export type TransactionFindAllToRepositoryParams = RepositoryPaginationParams &
  SortParams<TransactionsSortableFieldsEnum> &
  TransactionFindAllFilters;

export interface MonthlyTransactionTotals {
  expensesInCents: number;
  incomesInCents: number;
  transactionCount: number;
}

export interface BalanceTransactionTotals {
  currentMonth: MonthlyTransactionTotals;
  lastMonth: MonthlyTransactionTotals;
}

interface RankedTransaction
  extends Omit<BaseTransaction, "createdAt" | "updatedAt"> {
  ranking: number;
  amount: number;
}

export type TransactionRanking = RankedTransaction[];

export interface TransactionGraphDataPoint {
  date: string;
  income: number;
  expense: number;
  balance: number;
}

export interface TransactionGraphFilters {
  startDate: Date;
  endDateExclusive: Date;
}

export enum InstallmentScope {
  SINGLE = "SINGLE",
  THIS_AND_FOLLOWING = "THIS_AND_FOLLOWING",
  ALL = "ALL"
}
export interface TransactionRelationIds {
  originId: number;
  paymentMethodId?: number;
  categoryIds?: number[];
}

export interface TransactionRelations {
  origin: Origin;
  categoryIds?: number[];
}

export type TransactionRead = Omit<
  Transaction,
  "categories" | "subCategories"
> & {
  categories: (Category & Pick<CategoryTreeNode, "parentId" | "isArchived">)[];
  categoryIds: number[];
  categoryAncestors: CategoryTreeNode[];
};

export type TransactionWriteTarget = Pick<
  Transaction,
  "id" | "installmentGroupId"
>;
export interface InstallmentCreateResult {
  groupId: number;
  installmentsCount: number;
}
export interface InstallmentGroupResult {
  group: TransactionInstallmentGroup;
  currentTotalAmount: number;
  remainingCount: number;
  data: TransactionRead[];
  total: number;
}
export class TransactionWriteError extends Error {
  readonly kind: "notFound" | "badRequest";

  constructor({
    kind,
    message
  }: {
    kind: "notFound" | "badRequest";
    message: string;
  }) {
    super(message);
    this.kind = kind;
  }
}

export class TransactionDuplicateConfirmationError extends Error {
  readonly code = "TRANSACTION_DUPLICATE_CONFIRMATION_REQUIRED";

  constructor() {
    super("Uma transação com os mesmos dados foi criada recentemente.");
  }
}

export interface ScheduledInstallment {
  amount: number;
  transactionDate: Date;
  installmentNumber: number;
}

export type CreateTransactionData = CreateOrUpdateAllTransactionProps & {
  idempotencyKey: string;
  confirmDuplicate?: boolean;
  installments?: { count: number };
};

export interface CreateTransactionParams {
  userId: number;
  paymentMethodId: number;
  relations: TransactionRelations;
  data: CreateOrUpdateAllTransactionProps;
  request: FinancialCommandRequest;
  confirmDuplicate?: boolean;
}

export interface CreateInstallmentsParams extends CreateTransactionParams {
  schedule: ScheduledInstallment[];
}

export interface FindInstallmentGroupParams extends RepositoryPaginationParams {
  userId: number;
  groupId: number;
}

export interface InstallmentSelectionParams {
  userId: number;
  transaction: TransactionWriteTarget;
  scope: InstallmentScope;
}

export interface UpdateTransactionParams {
  userId: number;
  paymentMethodId?: number;
  transaction: TransactionWriteTarget;
  relations: TransactionRelations;
  data: CreateOrUpdateAllTransactionProps;
}

export interface UpdateInstallmentsParams
  extends Omit<UpdateTransactionParams, "transaction"> {
  groupId: number;
}

export abstract class TransactionRepository {
  abstract findAll(params: {
    userId: number;
    queryParams: TransactionFindAllToRepositoryParams;
  }): Promise<RepositoryToPaginationReturn<TransactionRead>>;
  abstract findById(params: {
    transactionId: number;
  }): Promise<TransactionRead | null>;
  abstract create(params: CreateTransactionParams): Promise<void>;
  abstract createInstallments(
    params: CreateInstallmentsParams
  ): Promise<InstallmentCreateResult>;
  abstract findInstallmentGroup(
    params: FindInstallmentGroupParams
  ): Promise<InstallmentGroupResult | null>;
  abstract updateInstallments(params: UpdateInstallmentsParams): Promise<void>;
  abstract deleteInstallments(
    params: InstallmentSelectionParams
  ): Promise<void>;
  abstract update(params: UpdateTransactionParams): Promise<void>;
  abstract delete(params: {
    transaction: TransactionWriteTarget;
  }): Promise<void>;
  abstract getCurrentBalance(params: {
    userId: number;
  }): Promise<BalanceTransactionTotals>;
  abstract getCurrentMonthTopFiveTransactions(params: {
    userId: number;
    type?: TransactionType;
  }): Promise<TransactionRanking>;
  abstract getTransactionGraphData(params: {
    userId: number;
    filters: TransactionGraphFilters;
  }): Promise<TransactionGraphDataPoint[]>;
}
