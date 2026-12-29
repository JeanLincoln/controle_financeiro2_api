import {
  calendarDate,
  MAX_INSTALLMENTS
} from "@utils/transaction/installment-schedule";
import { MAX_TRANSACTION_ID } from "@domain/repositories/transaction.repository";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsDefined,
  IsInt,
  IsObject,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested
} from "class-validator";
import { TransactionFieldsDto } from "./transaction.dto";

class TransactionInstallmentsDto {
  @ApiProperty({ example: 3, minimum: 2, maximum: MAX_INSTALLMENTS })
  @Transform(({ obj }) => obj.count, { toClassOnly: true })
  @IsInt()
  @Min(2)
  @Max(MAX_INSTALLMENTS)
  count: number;
}

export class CreateTransactionDto extends TransactionFieldsDto {
  @ApiProperty({
    example: 1,
    minimum: 1,
    maximum: MAX_TRANSACTION_ID,
    description: "ID de um método de pagamento ativo do usuário."
  })
  @Transform(({ obj }) => obj.paymentMethodId, { toClassOnly: true })
  @IsInt()
  @Min(1)
  @Max(MAX_TRANSACTION_ID)
  paymentMethodId: number;

  @Transform(({ obj, value }) => {
    if (obj.installments === undefined || obj.transactionDate instanceof Date) {
      return value;
    }

    try {
      return calendarDate({ value: obj.transactionDate });
    } catch {
      return new Date(NaN);
    }
  })
  declare transactionDate: Date;

  @ApiProperty({
    format: "uuid",
    description: "Reuse the same key for retries of the same creation request."
  })
  @IsUUID()
  idempotencyKey: string;

  @ApiPropertyOptional({
    description: "Confirms creation after a recent duplicate warning."
  })
  @Transform(({ obj }) => obj.confirmDuplicate)
  @ValidateIf(
    (input: CreateTransactionDto) => input.confirmDuplicate !== undefined
  )
  @IsBoolean()
  confirmDuplicate?: boolean;

  @ApiPropertyOptional({
    type: TransactionInstallmentsDto,
    description:
      "Splits amount into monthly installments starting on transactionDate (YYYY-MM-DD)."
  })
  @ValidateIf((input: CreateTransactionDto) => input.installments !== undefined)
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => TransactionInstallmentsDto)
  installments?: TransactionInstallmentsDto;
}
