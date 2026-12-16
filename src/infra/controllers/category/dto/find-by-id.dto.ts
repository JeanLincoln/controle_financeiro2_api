import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsInt, Max, Min } from "class-validator";

export class FindCategoryByIdParamDto {
  @ApiProperty({
    description: "The category id",
    example: 1
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  @Transform(({ value }) => Number(value))
  categoryId: number;
}
