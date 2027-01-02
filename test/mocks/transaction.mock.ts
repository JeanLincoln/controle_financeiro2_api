import { USER_MOCK, USER_MOCK_2 } from "./user.mock";
import {
  CreateOrUpdateAllTransactionProps,
  TransactionRead,
  TransactionsSortableFieldsEnum
} from "@domain/repositories/transaction.repository";
import { ORIGIN_MOCK } from "./origin.mock";
import {
  OTHER_PAYMENT_METHOD_MOCK,
  PAYMENT_METHOD_MOCK
} from "./payment-method.mock";
import {
  Transaction,
  TransactionType
} from "@domain/entities/transaction.entity";
import {
  PaginatedResult,
  PaginationMeta
} from "@domain/entities/common/pagination.entity";
import {
  PAGINATION_PARAMS_MOCK,
  PAGINATION_TO_REPOSITORY_PARAMS_MOCK
} from "./pagination.mock";
import { SortOrderEnum } from "@domain/entities/common/sort.entity";

export const CREATE_OR_UPDATE_TRANSACTION_MOCK: CreateOrUpdateAllTransactionProps =
  {
    name: "Transaction",
    description: "Transaction description",
    amount: 100,
    transactionDate: new Date(),
    type: TransactionType.INCOME
  };

type TransactionFixture = Transaction & TransactionRead;

export const TRANSACTIONS_MOCK: TransactionFixture[] = Array.from(
  { length: 10 },
  (_, index) => ({
    id: index + 1,
    name: `Transaction ${index + 1}`,
    description: `Transaction description ${index + 1}`,
    type:
      (index + 1) % 2 === 0 ? TransactionType.INCOME : TransactionType.EXPENSE,
    amount: (index + 1) * 10,
    transactionDate: new Date(),
    categories: [],
    categoryIds: [],
    categoryAncestors: [],
    subCategories: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    origin: ORIGIN_MOCK,
    paymentMethodId:
      index % 2 === 0 ? PAYMENT_METHOD_MOCK.id : OTHER_PAYMENT_METHOD_MOCK.id,
    paymentMethod:
      index % 2 === 0 ? PAYMENT_METHOD_MOCK : OTHER_PAYMENT_METHOD_MOCK,
    userId: index % 2 === 0 ? USER_MOCK.id : USER_MOCK_2.id,
    user: index % 2 === 0 ? USER_MOCK : USER_MOCK_2
  })
);

export const INCOME_TRANSACTIONS_MOCK: Transaction[] = TRANSACTIONS_MOCK.filter(
  (transaction) => transaction.type === TransactionType.INCOME
);

export const EXPENSE_TRANSACTIONS_MOCK: Transaction[] =
  TRANSACTIONS_MOCK.filter(
    (transaction) => transaction.type === TransactionType.EXPENSE
  );

export const USER_1_TRANSACTIONS_MOCK: TransactionFixture[] =
  TRANSACTIONS_MOCK.filter(
    (transaction) => transaction.user.id === USER_MOCK.id
  );
export const USER_2_TRANSACTIONS_MOCK: TransactionFixture[] =
  TRANSACTIONS_MOCK.filter(
    (transaction) => transaction.user.id === USER_MOCK_2.id
  );

const TRANSACTION_PAGINATION_META_MOCK: PaginationMeta = {
  page: 1,
  limit: 10,
  total: 5,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
  firstPage: 1,
  lastPage: 1,
  from: 1,
  to: 5
};

export const TRANSACTIONS_SORT_MOCK = {
  sortBy: TransactionsSortableFieldsEnum.updatedAt,
  sortOrder: SortOrderEnum.DESC
};

export const TRANSACTIONS_PAGINATION_AND_SORT_PARAMS_MOCK = {
  ...PAGINATION_PARAMS_MOCK,
  ...TRANSACTIONS_SORT_MOCK
};

export const TRANSACTIONS_PAGINATION_AND_SORT_TO_REPOSITORY_PARAMS_MOCK = {
  ...PAGINATION_TO_REPOSITORY_PARAMS_MOCK,
  ...TRANSACTIONS_SORT_MOCK
};

export const USER_1_PAGINATED_TRANSACTIONS_MOCK: PaginatedResult<Transaction> =
  {
    data: USER_1_TRANSACTIONS_MOCK,
    pagination: TRANSACTION_PAGINATION_META_MOCK
  };

export const USER_2_PAGINATED_TRANSACTIONS_MOCK: PaginatedResult<Transaction> =
  {
    data: USER_2_TRANSACTIONS_MOCK,
    pagination: TRANSACTION_PAGINATION_META_MOCK
  };
