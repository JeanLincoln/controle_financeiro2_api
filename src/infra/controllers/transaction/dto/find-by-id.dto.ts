import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsInt, IsNotEmpty, Max, Min } from "class-validator";
import { MAX_TRANSACTION_ID } from "@domain/repositories/transaction.repository";

export class FindTransactionByIdParamDto {
  @ApiProperty({ description: "The id of the transaction", example: 1 })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(MAX_TRANSACTION_ID)
  @Transform(({ value }) => Number(value))
  transactionId: number;
}
