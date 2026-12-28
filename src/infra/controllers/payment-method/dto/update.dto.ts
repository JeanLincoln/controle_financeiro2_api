import { CreatePaymentMethodDto } from "./create.dto";
import { FindPaymentMethodByIdParamDto } from "./find-by-id.dto";

export class UpdatePaymentMethodParamDto extends FindPaymentMethodByIdParamDto {}

export class UpdatePaymentMethodDto extends CreatePaymentMethodDto {}
