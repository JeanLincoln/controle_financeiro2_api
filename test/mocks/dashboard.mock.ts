import { BalanceTransactionTotals } from "@domain/repositories/transaction.repository";
import { CurrentBalance } from "@use-cases/dashboard/balance/balance.use-case";

const emptyMonth = {
  expensesInCents: 0,
  incomesInCents: 0,
  transactionCount: 0
};
const fullMonth = {
  expensesInCents: 10_000,
  incomesInCents: 20_000,
  transactionCount: 2
};

export const EMPTY_INCOMES_AND_EXPENSES_MOCK: BalanceTransactionTotals = {
  currentMonth: emptyMonth,
  lastMonth: emptyMonth
};

export const EMPTY_BALANCE_MOCK: CurrentBalance = {
  currentMonth: {
    totalExpenses: 0,
    totalIncomes: 0,
    totalBalance: 0,
    totalTransactions: 0
  },
  lastMonth: {
    totalExpenses: 0,
    totalIncomes: 0,
    totalBalance: 0,
    totalTransactions: 0
  },
  variation: {
    expenses: {
      total: 0,
      percentage: null
    },
    incomes: {
      total: 0,
      percentage: null
    },
    balance: {
      total: 0,
      percentage: null
    }
  }
};

export const ONLY_CURRENT_MONTH_TRANSACTIONS_MOCK: BalanceTransactionTotals = {
  currentMonth: fullMonth,
  lastMonth: emptyMonth
};

export const ONLY_CURRENT_MONTH_BALANCE_MOCK: CurrentBalance = {
  ...EMPTY_BALANCE_MOCK,
  currentMonth: {
    totalExpenses: 100,
    totalIncomes: 200,
    totalBalance: 100,
    totalTransactions: 2
  },
  variation: {
    expenses: {
      total: 100,
      percentage: null
    },
    incomes: {
      total: 200,
      percentage: null
    },
    balance: {
      total: 100,
      percentage: null
    }
  }
};

export const ONLY_LAST_MONTH_TRANSACTIONS_MOCK: BalanceTransactionTotals = {
  currentMonth: emptyMonth,
  lastMonth: fullMonth
};

export const ONLY_LAST_MONTH_BALANCE_MOCK: CurrentBalance = {
  ...EMPTY_BALANCE_MOCK,
  lastMonth: {
    totalExpenses: 100,
    totalIncomes: 200,
    totalBalance: 100,
    totalTransactions: 2
  },
  variation: {
    expenses: {
      total: -100,
      percentage: null
    },
    incomes: {
      total: -200,
      percentage: null
    },
    balance: {
      total: -100,
      percentage: null
    }
  }
};

export const NORMAL_TRANSACTIONS_MOCK: BalanceTransactionTotals = {
  currentMonth: fullMonth,
  lastMonth: fullMonth
};

export const NORMAL_BALANCE_MOCK: CurrentBalance = {
  ...ONLY_CURRENT_MONTH_BALANCE_MOCK,
  ...ONLY_LAST_MONTH_BALANCE_MOCK,
  currentMonth: {
    ...ONLY_CURRENT_MONTH_BALANCE_MOCK.currentMonth,
    totalBalance: 100,
    totalExpenses: 100,
    totalIncomes: 200,
    totalTransactions: 2
  },
  lastMonth: {
    ...ONLY_LAST_MONTH_BALANCE_MOCK.lastMonth,
    totalBalance: 100,
    totalExpenses: 100,
    totalIncomes: 200,
    totalTransactions: 2
  },
  variation: {
    expenses: {
      total: 0,
      percentage: 0
    },
    incomes: {
      total: 0,
      percentage: 0
    },
    balance: {
      total: 0,
      percentage: 0
    }
  }
};

export const MIXED_TRANSACTIONS_MOCK: BalanceTransactionTotals = {
  currentMonth: {
    expensesInCents: 5000,
    incomesInCents: 0,
    transactionCount: 2
  },
  lastMonth: fullMonth
};

export const MIXED_BALANCE_MOCK: CurrentBalance = {
  currentMonth: {
    totalExpenses: 50,
    totalIncomes: 0,
    totalBalance: -50,
    totalTransactions: 2
  },
  lastMonth: {
    totalExpenses: 100,
    totalIncomes: 200,
    totalBalance: 100,
    totalTransactions: 2
  },
  variation: {
    expenses: {
      total: -50,
      percentage: -50
    },
    incomes: {
      total: -200,
      percentage: null
    },
    balance: {
      total: -150,
      percentage: -150
    }
  }
};

export const CreateFormattedMockDate = (
  date: Date,
  hours = 0,
  minutes = 0,
  seconds = 0
) => {
  const formattedDate = new Date(date);
  formattedDate.setHours(hours, minutes, seconds);
  return formattedDate;
};

export const TRANSACTION_GRAPH_FILTERS = {
  startDate: CreateFormattedMockDate(new Date(2025, 0, 1)),
  endDate: CreateFormattedMockDate(new Date(2025, 0, 1), 23, 59, 59)
};

export const TRANSACTION_GRAPH_DATA_MOCK = [
  {
    date: "2025-01-01",
    income: 200.2,
    expense: 100.5,
    balance: 99.7
  },
  {
    date: "2025-02-01",
    income: 300.2,
    expense: 400.5,
    balance: -100.3
  }
];

export const TRANSACTION_GRAPH_RETURN_MOCK = {
  data: TRANSACTION_GRAPH_DATA_MOCK
};

export const TRANSACTION_GRAPH_EMPTY_RETURN_MOCK = {
  data: []
};
