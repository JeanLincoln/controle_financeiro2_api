import { createHash } from "node:crypto";
import {
  FinancialCommandConflictError,
  FinancialCommandRequest
} from "@domain/repositories/financial-command-receipt";
import { EntityManager } from "typeorm";

interface GroupAuthorizationParams {
  manager: EntityManager;
  userId: number;
  groupId: number;
}

type FinancialCommandContext =
  | { scope: "PRIVATE" }
  | {
      scope: "GROUP";
      groupId: number;
      authorize: (params: GroupAuthorizationParams) => Promise<void>;
    };

interface ExecuteFinancialCommandParams<Result> {
  manager: EntityManager;
  userId: number;
  operation: string;
  context: FinancialCommandContext;
  request: FinancialCommandRequest;
  execute: (params: {
    manager: EntityManager;
    payloadHash: string;
  }) => Promise<Result>;
}

interface FinancialCommandReceipt<Result> {
  operation: string;
  payload_hash: string;
  response_body: Result;
}

export async function executeWithFinancialReceipt<
  Result extends object | null
>({
  manager,
  userId,
  operation,
  context,
  request,
  execute
}: ExecuteFinancialCommandParams<Result>): Promise<Result> {
  const requestKey = request.key.toLowerCase();
  const groupId = context.scope === "GROUP" ? context.groupId : null;
  const payloadHash = createHash("sha256")
    .update(
      JSON.stringify([
        operation,
        context.scope,
        groupId,
        request.normalizedPayload
      ])
    )
    .digest("hex");

  return manager.transaction("READ COMMITTED", async (transactionManager) => {
    await transactionManager.query(
      "SELECT pg_advisory_xact_lock($1, hashtext($2))",
      [userId, requestKey]
    );
    if (context.scope === "GROUP") {
      await context.authorize({
        manager: transactionManager,
        userId,
        groupId: context.groupId
      });
    }

    const [receipt] = await transactionManager.query<
      FinancialCommandReceipt<Result>[]
    >(
      `SELECT operation, payload_hash, response_body
       FROM financial_command_receipts
       WHERE user_id = $1 AND request_key = $2`,
      [userId, requestKey]
    );
    if (receipt) {
      if (
        receipt.operation !== operation ||
        receipt.payload_hash !== payloadHash
      ) {
        throw new FinancialCommandConflictError();
      }
      return receipt.response_body;
    }

    const response = await execute({
      manager: transactionManager,
      payloadHash
    });
    await transactionManager.query(
      `INSERT INTO financial_command_receipts
         (user_id, request_key, operation, payload_hash, response_body, created_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, statement_timestamp())`,
      [userId, requestKey, operation, payloadHash, JSON.stringify(response)]
    );
    return response;
  });
}
