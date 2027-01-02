import { MAX_TRANSACTION_ID } from "@domain/repositories/transaction.repository";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsInt, Max, Min, ValidateIf } from "class-validator";
import { TransactionFieldsDto } from "./transaction.dto";
import { FindTransactionByIdParamDto } from "./find-by-id.dto";

export class UpdateTransactionParamDto extends FindTransactionByIdParamDto {}
export class UpdateTransactionBodyDto extends TransactionFieldsDto {
  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    maximum: MAX_TRANSACTION_ID,
    description:
      "Na edição de um parcelamento, o método informado é aplicado à compra toda. Omita para manter o método atual."
  })
  @Transform(({ obj }) => obj.paymentMethodId, { toClassOnly: true })
  @ValidateIf(
    (input: UpdateTransactionBodyDto) => input.paymentMethodId !== undefined
  )
  @IsInt()
  @Min(1)
  @Max(MAX_TRANSACTION_ID)
  paymentMethodId?: number;
}
