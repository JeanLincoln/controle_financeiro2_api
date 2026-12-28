export interface FinancialCommandRequest {
  key: string;
  normalizedPayload: string;
}

export class FinancialCommandConflictError extends Error {
  constructor() {
    super("Esta chave já foi usada com outros dados.");
  }
}
