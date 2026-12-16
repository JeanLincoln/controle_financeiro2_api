import { BadRequestException, Injectable } from "@nestjs/common";
import { TransactionRepository } from "@domain/repositories/transaction.repository";

export interface TransactionGraphDataPoint {
  date: string;
  expense: number;
  income: number;
  balance: number;
}

export interface TransactionGraphData {
  data: TransactionGraphDataPoint[];
}

export interface TransactionGraphFilters {
  startDate: string;
  endDate: string;
}

@Injectable()
export class TransactionGraphUseCase {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async execute(
    userId: number,
    filters: TransactionGraphFilters
  ): Promise<TransactionGraphData> {
    const { startDate, endDate } = filters;
    if (startDate > endDate) {
      throw new BadRequestException(
        "A data inicial deve ser anterior ou igual à data final."
      );
    }

    const endDateExclusive = new Date(endDate);
    endDateExclusive.setUTCDate(endDateExclusive.getUTCDate() + 1);

    const graphData = await this.transactionRepository.getTransactionGraphData({
      userId,
      filters: { startDate: new Date(startDate), endDateExclusive }
    });

    return {
      data: graphData
    };
  }
}
