import { CategoryRemovalBlocker } from "@domain/repositories/category.repository";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

class PromotedCategoryDto {
  @ApiProperty({ example: 32 })
  id: number;

  @ApiProperty({ example: "Elétrica" })
  name: string;
}

export class CategoryRemovalPreviewDto {
  @ApiProperty({ example: 21 })
  categoryId: number;

  @ApiProperty({ type: "integer", nullable: true, example: 10 })
  parentId: number | null;

  @ApiProperty({ type: [PromotedCategoryDto] })
  children: PromotedCategoryDto[];

  @ApiProperty({ enum: ["delete", "archive", "blocked"] })
  action: "delete" | "archive" | "blocked";

  @ApiPropertyOptional({
    enum: ["archived_children", "duplicate_name"]
  })
  reason?: CategoryRemovalBlocker;
}
