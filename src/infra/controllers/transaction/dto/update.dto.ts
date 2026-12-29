import { MAX_TRANSACTION_ID } from "@domain/repositories/transaction.repository";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf
} from "class-validator";

import {
  TransactionFieldsDto,
  TransactionScopeQueryDto
} from "./transaction.dto";
import { FindTransactionByIdParamDto } from "./find-by-id.dto";

export class UpdateTransactionParamDto extends FindTransactionByIdParamDto {}
export class UpdateTransactionBodyDto extends TransactionFieldsDto {
  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    maximum: MAX_TRANSACTION_ID,
    description: "Ao omitir, cada lançamento mantém seu método atual."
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

export class UpdateTransactionQueryDto extends TransactionScopeQueryDto {
  @ApiPropertyOptional({
    default: false,
    description: "Aplicar o valor informado a cada parcela selecionada."
  })
  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value
  )
  @IsBoolean()
  changeAmount?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: "Reprogramar datas a partir da primeira parcela selecionada."
  })
  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value
  )
  @IsBoolean()
  changeDate?: boolean;
}
