import { AuthGuard } from "@infra/commons/guards/auth/auth.guard";
import { strictBodyValidationPipe } from "@infra/config/http-validation";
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
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse
} from "@nestjs/swagger";
import type { AuthenticatedRequest } from "@use-cases/auth/route-auth/route-auth.use-case";
import { ArchivePaymentMethodUseCase } from "@use-cases/payment-method/archive/archive.use-case";
import { CreatePaymentMethodUseCase } from "@use-cases/payment-method/create/create.use-case";
import { FindAllPaymentMethodUseCase } from "@use-cases/payment-method/find-all/find-all.use-case";
import { FindPaymentMethodByIdUseCase } from "@use-cases/payment-method/find-by-id/find-by-id.use-case";
import { UpdatePaymentMethodUseCase } from "@use-cases/payment-method/update/update.use-case";
import { ArchivePaymentMethodParamDto } from "./dto/archive.dto";
import { CreatePaymentMethodDto } from "./dto/create.dto";
import { FindAllPaymentMethodsQueryDto } from "./dto/find-all.dto";
import { FindPaymentMethodByIdParamDto } from "./dto/find-by-id.dto";
import { PaymentMethodDto } from "./dto/payment-method.dto";
import {
  UpdatePaymentMethodDto,
  UpdatePaymentMethodParamDto
} from "./dto/update.dto";

@ApiCookieAuth()
@UseGuards(AuthGuard)
@Controller("payment-methods")
export class PaymentMethodController {
  constructor(
    private readonly findAllPaymentMethodUseCase: FindAllPaymentMethodUseCase,
    private readonly findPaymentMethodByIdUseCase: FindPaymentMethodByIdUseCase,
    private readonly createPaymentMethodUseCase: CreatePaymentMethodUseCase,
    private readonly updatePaymentMethodUseCase: UpdatePaymentMethodUseCase,
    private readonly archivePaymentMethodUseCase: ArchivePaymentMethodUseCase
  ) {}

  @Get()
  @ApiOkResponse({
    description: "Página de métodos do usuário e metadados de paginação."
  })
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: FindAllPaymentMethodsQueryDto
  ) {
    return this.findAllPaymentMethodUseCase.execute({
      userId: req.user.id,
      includeArchived: query.includeArchived,
      page: query.page,
      limit: query.limit
    });
  }

  @Get(":paymentMethodId")
  @ApiOkResponse({ type: PaymentMethodDto })
  @ApiNotFoundResponse({ description: "Método indisponível para o usuário." })
  findById(
    @Req() req: AuthenticatedRequest,
    @Param() params: FindPaymentMethodByIdParamDto
  ) {
    return this.findPaymentMethodByIdUseCase.execute({
      userId: req.user.id,
      paymentMethodId: params.paymentMethodId
    });
  }

  @Post()
  @ApiCreatedResponse({ type: PaymentMethodDto })
  @ApiBadRequestResponse({ description: "Corpo inválido." })
  @ApiConflictResponse({
    description: "O usuário já tem um método ativo com esse nome."
  })
  create(
    @Req() req: AuthenticatedRequest,
    @Body(strictBodyValidationPipe) body: CreatePaymentMethodDto
  ) {
    return this.createPaymentMethodUseCase.execute({
      userId: req.user.id,
      name: body.name,
      color: body.color,
      icon: body.icon
    });
  }

  @Put(":paymentMethodId")
  @ApiOkResponse({ description: "Método de pagamento atualizado." })
  @ApiBadRequestResponse({ description: "Corpo ou identificador inválido." })
  @ApiNotFoundResponse({
    description: "Método ativo indisponível para o usuário."
  })
  @ApiConflictResponse({
    description: "O usuário já tem um método ativo com esse nome."
  })
  update(
    @Req() req: AuthenticatedRequest,
    @Param() params: UpdatePaymentMethodParamDto,
    @Body(strictBodyValidationPipe) body: UpdatePaymentMethodDto
  ) {
    return this.updatePaymentMethodUseCase.execute({
      userId: req.user.id,
      paymentMethodId: params.paymentMethodId,
      name: body.name,
      color: body.color,
      icon: body.icon
    });
  }

  @Delete(":paymentMethodId")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Método arquivado." })
  @ApiNotFoundResponse({ description: "Método indisponível para o usuário." })
  archive(
    @Req() req: AuthenticatedRequest,
    @Param() params: ArchivePaymentMethodParamDto
  ) {
    return this.archivePaymentMethodUseCase.execute({
      userId: req.user.id,
      paymentMethodId: params.paymentMethodId
    });
  }
}
