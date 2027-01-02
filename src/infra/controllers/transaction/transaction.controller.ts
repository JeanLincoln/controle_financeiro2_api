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
  UpdateTransactionParamDto
} from "./dto/update.dto";
import { DeleteTransactionUseCase } from "@use-cases/transaction/delete/delete.use-case";
import { DeleteTransactionParamDto } from "./dto/delete.dto";
import { TransactionScopeQueryDto } from "./dto/transaction.dto";
import { TransactionRead } from "@domain/repositories/transaction.repository";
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
    const { originId, paymentMethodId, categoryIds, ...data } = body;
    return this.createTransactionUseCase.execute({
      userId: req.user.id,
      relationIds: {
        originId,
        paymentMethodId,
        categoryIds
      },
      input: data
    });
  }

  @Get("installments/:groupId")
  @ApiOperation({
    summary:
      "Lista parcelas por número, com categorias diretas, ancestrais e totais do grupo."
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
  @ApiOperation({
    description:
      "categoryIds contém os vínculos diretos e categoryAncestors contém os nós implícitos."
  })
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query()
    queryParams: FindAllTransactionsQueryParamDto
  ): Promise<PaginatedResult<TransactionRead>> {
    return this.findAllTransactionUseCase.execute({
      userId: req.user.id,
      queryParams
    });
  }

  @Get(":transactionId")
  @ApiOperation({
    description:
      "categoryIds contém os vínculos diretos e categoryAncestors contém os nós implícitos."
  })
  async findById(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindTransactionByIdParamDto
  ) {
    return this.findTransactionByIdUseCase.execute({
      userId: req.user.id,
      transactionId: params.transactionId
    });
  }

  @Put("installments/:groupId")
  @ApiOperation({
    summary: "Altera a compra parcelada inteira.",
    description:
      "Informe em amount o total das parcelas existentes e em transactionDate a data da primeira delas. Alterar esses campos recalcula valores ou datas em todo o grupo."
  })
  @ApiBadRequestResponse({
    description: "Valor, calendário ou relacionamento inválido."
  })
  @ApiNotFoundResponse({
    description: "Parcelamento indisponível para o usuário."
  })
  async updateInstallmentGroup(
    @Req() req: AuthenticatedRequest,
    @Param() { groupId }: FindTransactionGroupParamDto,
    @Body(strictBodyValidationPipe) body: UpdateTransactionBodyDto
  ) {
    const { originId, paymentMethodId, categoryIds, ...data } = body;
    return this.updateTransactionUseCase.executeInstallmentGroup({
      userId: req.user.id,
      groupId,
      relationIds: { originId, paymentMethodId, categoryIds },
      data
    });
  }

  @Put(":transactionId")
  @ApiOperation({ summary: "Altera uma transação avulsa." })
  @ApiConflictResponse({
    description: "Parcelas devem ser editadas pela rota do parcelamento."
  })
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
    transactionData: UpdateTransactionBodyDto
  ) {
    const { originId, paymentMethodId, categoryIds, ...data } = transactionData;
    return this.updateTransactionUseCase.execute({
      userId: req.user.id,
      transactionId: params.transactionId,
      relationIds: {
        originId,
        paymentMethodId,
        categoryIds
      },
      data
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
