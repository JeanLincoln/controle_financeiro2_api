import { ApiProperty } from "@nestjs/swagger";
import { IsISO8601, Matches } from "class-validator";

const CALENDAR_DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export class TransactionGraphQueryDto {
  @ApiProperty({
    description: "First calendar day in UTC, inclusive",
    format: "date",
    example: "2025-01-01"
  })
  @Matches(CALENDAR_DAY_FORMAT)
  @IsISO8601({ strict: true })
  startDate: string;

  @ApiProperty({
    description: "Last calendar day in UTC, inclusive",
    format: "date",
    example: "2025-01-31"
  })
  @Matches(CALENDAR_DAY_FORMAT)
  @IsISO8601({ strict: true })
  endDate: string;
}
