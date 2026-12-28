import { PaginationQueryDto } from "@infra/commons/dto/pagination.dto";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsBoolean } from "class-validator";

export class FindAllPaymentMethodsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ default: false })
  @Type(() => String)
  @Transform(({ value }) =>
    value === "true" ? true : value === "false" ? false : value
  )
  @IsBoolean()
  includeArchived = false;
}
