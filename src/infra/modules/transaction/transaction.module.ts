import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { AuthModule } from "../auth/auth.module";
import { UserModule } from "../user/user.module";
import { CreateTransactionUseCase } from "@use-cases/transaction/create/create.use-case";
import { TransactionController } from "@infra/controllers/transaction/transaction.controller";
import { CategoryModule } from "../category/category.module";
import { SubCategoryModule } from "../sub-category/sub-category.module";
import { OriginModule } from "../origin/origin.module";
import { PaymentMethodModule } from "../payment-method/payment-method.module";
import { FindAllTransactionUseCase } from "@use-cases/transaction/find-all/find-all.use-case";
import { UpdateTransactionUseCase } from "@use-cases/transaction/update/update.use-case";
import { DeleteTransactionUseCase } from "@use-cases/transaction/delete/delete.use-case";
import { PaginationModule } from "../pagination/pagination.module";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UserModule,
    CategoryModule,
    SubCategoryModule,
    OriginModule,
    PaymentMethodModule,
    PaginationModule
  ],
  controllers: [TransactionController],
  providers: [
    CreateTransactionUseCase,
    FindAllTransactionUseCase,
    FindTransactionByIdUseCase,
    UpdateTransactionUseCase,
    DeleteTransactionUseCase
  ]
})
export class TransactionModule {}
