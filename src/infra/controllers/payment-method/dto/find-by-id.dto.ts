import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min } from "class-validator";

export class FindPaymentMethodByIdParamDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 2_147_483_647 })
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  paymentMethodId: number;
}
