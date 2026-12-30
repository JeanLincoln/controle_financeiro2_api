import { CategoryTreeNode } from "@domain/repositories/category.repository";
import { PaginationQueryDto } from "@infra/commons/dto/pagination.dto";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, Max, MaxLength } from "class-validator";

export class FindAllCategoriesQueryParamDto extends PaginationQueryDto {
  @Max(2_147_483_647)
  declare page?: number;

  @ApiPropertyOptional({
    description: "Match part of the category name, ignoring case and accents.",
    example: "cafe",
    maxLength: 100
  })
  @Transform(({ obj }) => obj.search, { toClassOnly: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CategoryTreeNodeDto implements CategoryTreeNode {
  @ApiProperty({ example: 12 })
  id: number;

  @ApiProperty({ type: "integer", nullable: true, example: 7 })
  parentId: number | null;

  @ApiProperty({ example: "Café" })
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ type: String, nullable: true })
  color: string | null;

  @ApiProperty({ type: String, nullable: true })
  icon: string | null;

  @ApiProperty({ example: false })
  isArchived: boolean;
}
