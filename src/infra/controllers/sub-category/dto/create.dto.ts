import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min
} from "class-validator";

export class CreateSubCategoryParams {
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
}

export class CreateSubCategoryBodyDto {
  @ApiProperty({
    description: "The name of the sub category",
    example: "Sub Category 1",
    maxLength: 100
  })
  @Transform(({ obj }) => obj.name, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: "The description of the sub category",
    example: "Sub Category 1 description",
    type: String,
    nullable: true
  })
  @IsString()
  @IsOptional()
  description?: string | null;

  @ApiProperty({
    description: "The color of the sub category",
    example: "#000000",
    maxLength: 7
  })
  @Transform(({ obj }) => obj.color, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(7)
  color: string;

  @ApiProperty({
    description: "The icon of the sub category",
    example: "fa-solid fa-house",
    maxLength: 255
  })
  @Transform(({ obj }) => obj.icon, { toClassOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  icon: string;
}
