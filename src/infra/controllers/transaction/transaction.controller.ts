import { strictBodyValidationPipe } from "@infra/config/http-validation";
import { PaginationQueryDto } from "@infra/commons/dto/pagination.dto";
import { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation
} from "@nestjs/swagger";
import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiCookieAuth } from "@nestjs/swagger";
import { CreateTransactionUseCase } from "@use-cases/transaction/create/create.use-case";
import { CreateTransactionDto } from "./dto/create.dto";
import { FindTransactionByIdParamDto } from "./dto/find-by-id.dto";
import { FindAllTransactionUseCase } from "@use-cases/transaction/find-all/find-all.use-case";
import { UpdateTransactionUseCase } from "@use-cases/transaction/update/update.use-case";
import {
  UpdateTransactionBodyDto,
  UpdateTransactionParamDto,
  UpdateTransactionQueryDto
} from "./dto/update.dto";
import { DeleteTransactionUseCase } from "@use-cases/transaction/delete/delete.use-case";
import { DeleteTransactionParamDto } from "./dto/delete.dto";
import { TransactionScopeQueryDto } from "./dto/transaction.dto";
import { Transaction } from "@domain/entities/transaction.entity";
import { PaginatedResult } from "@domain/entities/common/pagination.entity";
import {
  FindAllTransactionsQueryParamDto,
  FindTransactionGroupParamDto
} from "./dto/find-all.dto";
import { FindTransactionByIdUseCase } from "@use-cases/transaction/find-by-id/find-by-id.use-case";

@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("transaction")
export class TransactionController {
  constructor(
    private readonly createTransactionUseCase: CreateTransactionUseCase,
    private readonly findAllTransactionUseCase: FindAllTransactionUseCase,
    private readonly findTransactionByIdUseCase: FindTransactionByIdUseCase,
    private readonly updateTransactionUseCase: UpdateTransactionUseCase,
    private readonly deleteTransactionUseCase: DeleteTransactionUseCase
  ) {}

  @Post()
  @ApiCreatedResponse({
    description:
      "Empty response for a single transaction. Installment creation returns groupId and installmentsCount."
  })
  @ApiBadRequestResponse({ description: "The creation data is invalid." })
  @ApiForbiddenResponse({
    description: "An association belongs to another user."
  })
  @ApiNotFoundResponse({ description: "An association was not found." })
  @ApiConflictResponse({
    description:
      "The idempotency key was already used with a different request, or a recent identical creation requires confirmation."
  })
  async create(
    @Req() req: AuthenticatedRequest,
    @Body(strictBodyValidationPipe) body: CreateTransactionDto
  ) {
    const {
      originId,
      paymentMethodId,
      categoriesIds,
      subCategoriesIds,
      ...data
    } = body;
    return this.createTransactionUseCase.execute({
      userId: req.user.id,
      relationIds: {
        originId,
        paymentMethodId,
        categoriesIds,
        subCategoriesIds
      },
      input: data
    });
  }

  @Get("installments/:groupId")
  @ApiOperation({
    summary: "Lista parcelas por número, com totais original e atual do grupo."
  })
  findInstallmentGroup(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindTransactionGroupParamDto,
    @Query() query: PaginationQueryDto
  ) {
    return this.findAllTransactionUseCase.findInstallmentGroup({
      userId: req.user.id,
      groupId: params.groupId,
      page: query.page,
      limit: query.limit
    });
  }

  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query()
    queryParams: FindAllTransactionsQueryParamDto
  ): Promise<PaginatedResult<Transaction>> {
    return this.findAllTransactionUseCase.execute({
      userId: req.user.id,
      queryParams
    });
  }

  @Get(":transactionId")
  async findById(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindTransactionByIdParamDto
  ) {
    return this.findTransactionByIdUseCase.execute({
      userId: req.user.id,
      transactionId: params.transactionId
    });
  }

  @Put(":transactionId")
  @ApiBadRequestResponse({
    description:
      "Invalid data or archived method selected for a new assignment."
  })
  @ApiNotFoundResponse({
    description: "Transaction or payment method not found for the user."
  })
  async update(
    @Req() req: AuthenticatedRequest,
    @Param() params: UpdateTransactionParamDto,
    @Body(strictBodyValidationPipe)
    transactionData: UpdateTransactionBodyDto,
    @Query() options: UpdateTransactionQueryDto
  ) {
    const {
      originId,
      paymentMethodId,
      categoriesIds,
      subCategoriesIds,
      ...data
    } = transactionData;
    return this.updateTransactionUseCase.execute({
      userId: req.user.id,
      transactionId: params.transactionId,
      relationIds: {
        originId,
        paymentMethodId,
        categoriesIds,
        subCategoriesIds
      },
      data,
      options
    });
  }

  @HttpCode(204)
  @Delete(":transactionId")
  async delete(
    @Req() req: AuthenticatedRequest,
    @Param() params: DeleteTransactionParamDto,
    @Query() options: TransactionScopeQueryDto
  ) {
    return this.deleteTransactionUseCase.execute({
      userId: req.user.id,
      transactionId: params.transactionId,
      scope: options.scope
    });
  }
}
