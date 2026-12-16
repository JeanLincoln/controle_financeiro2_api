import { Module } from "@nestjs/common";
import { PaginationUseCase } from "@use-cases/common/pagination/pagination.use-case";

@Module({
  providers: [PaginationUseCase],
  exports: [PaginationUseCase]
})
export class PaginationModule {}
