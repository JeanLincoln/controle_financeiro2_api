import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsInt, Max, Min } from "class-validator";

export class FindSubCategoryByIdParamDto {
  @ApiProperty({
    description: "The category id",
    example: 1
  })
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  @IsNotEmpty()
  @Transform(({ value }) => Number(value))
  categoryId: number;

  @ApiProperty({
    description: "The sub-category id",
    example: 1
  })
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  @IsNotEmpty()
  @Transform(({ value }) => Number(value))
  subCategoryId: number;
}
