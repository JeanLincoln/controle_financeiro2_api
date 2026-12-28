import {
  InstallmentScope,
  MAX_TRANSACTION_ID
} from "@domain/repositories/transaction.repository";
import { TransactionType } from "@domain/entities/transaction.entity";
import { TransactionTypeValidations } from "@infra/commons/decorators/dto-decorators/transaction-type-validation.decorator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface
} from "class-validator";
import {
  hasCentPrecision,
  MAX_TRANSACTION_AMOUNT
} from "@utils/transaction/installment-schedule";

@ValidatorConstraint()
class TransactionAmountPrecision implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === "number" && hasCentPrecision({ amount: value });
  }

  defaultMessage(): string {
    return "amount must have at most two decimal places";
  }
}

function validateTransactionDate({
  input,
  converted
}: {
  input: unknown;
  converted: Date;
}): Date {
  if (input instanceof Date) return converted;
  if (typeof input !== "string") return new Date(NaN);
  const date = /^([0-9]{4}-[0-9]{2}-[0-9]{2})(?:T|$)/.exec(input)?.[1];
  if (!date) return new Date(NaN);

  const calendar = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isFinite(calendar.getTime()) &&
    calendar.toISOString().slice(0, 10) === date
  ) {
    return converted;
  }
  return new Date(NaN);
}

export class TransactionFieldsDto {
  @ApiProperty({
    example: "Salary",
    description: "The name of the transaction",
    maxLength: 255
  })
  @Transform(({ obj }) => obj.name, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({
    example: "Monthly salary payment",
    description: "A brief description of the transaction",
    type: String,
    nullable: true,
    maxLength: 255
  })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  description?: string | null;

  @TransactionTypeValidations({
    description: "Whether the transaction is income or an expense.",
    required: true
  })
  @IsNotEmpty()
  type: TransactionType;

  @ApiProperty({
    description: "Transaction amount in reais, with up to two decimal places.",
    example: 100.2,
    minimum: 0.01,
    maximum: MAX_TRANSACTION_AMOUNT
  })
  @IsNumber()
  @Validate(TransactionAmountPrecision)
  @Min(0.01)
  @Max(MAX_TRANSACTION_AMOUNT)
  @Transform(({ obj, value }) =>
    typeof obj.amount === "number" || typeof obj.amount === "string"
      ? value
      : Number.NaN
  )
  amount: number;

  @ApiProperty({
    description: "Transaction date in YYYY-MM-DD or ISO timestamp format.",
    example: "2025-01-01",
    type: String
  })
  @Type(() => Date)
  @Transform(({ obj, value }) =>
    validateTransactionDate({ input: obj.transactionDate, converted: value })
  )
  @IsDate()
  transactionDate: Date;

  @ApiProperty({
    example: 1,
    description: "The ID of the origin associated with the transaction",
    minimum: 1,
    maximum: MAX_TRANSACTION_ID
  })
  @Transform(({ obj }) => obj.originId, { toClassOnly: true })
  @IsInt()
  @Max(MAX_TRANSACTION_ID)
  @Min(1)
  @IsNotEmpty()
  originId: number;

  @ApiProperty({
    description: "The IDs of the categories associated with the transaction",
    example: [1, 2, 3],
    type: [Number]
  })
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_TRANSACTION_ID, { each: true })
  categoriesIds: number[];

  @ApiProperty({
    description:
      "The IDs of the sub-categories associated with the transaction",
    example: [1, 2, 3],
    type: [Number]
  })
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_TRANSACTION_ID, { each: true })
  subCategoriesIds: number[];
}

export class TransactionScopeQueryDto {
  @ApiPropertyOptional({
    enum: InstallmentScope,
    default: InstallmentScope.SINGLE,
    description: "Seleção por número original da parcela, não por data."
  })
  @IsEnum(InstallmentScope)
  scope: InstallmentScope = InstallmentScope.SINGLE;
}
