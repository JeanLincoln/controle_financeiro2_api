import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsInt, Max, Min } from "class-validator";

export class FindOriginByIdParamDto {
  @ApiProperty({ description: "The id of the origin", example: 1 })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  @Transform(({ value }) => Number(value))
  originId: number;
}
