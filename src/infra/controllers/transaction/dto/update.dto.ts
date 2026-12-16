import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsBoolean, IsOptional } from "class-validator";

import {
  TransactionFieldsDto,
  TransactionScopeQueryDto
} from "./transaction.dto";
import { FindTransactionByIdParamDto } from "./find-by-id.dto";

export class UpdateTransactionParamDto extends FindTransactionByIdParamDto {}
export class UpdateTransactionBodyDto extends TransactionFieldsDto {}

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
