import { EntityManager } from "typeorm";
import { executeWithFinancialReceipt } from "./financial-command-receipt";

describe("executeWithFinancialReceipt", () => {
  it("denies a group command before querying for a receipt when authorization fails", async () => {
    const transactionManager = {
      query: jest.fn().mockResolvedValue([])
    };
    const manager = {
      transaction: jest.fn(async (_level, callback) =>
        callback(transactionManager)
      )
    } as unknown as EntityManager;
    const denied = new Error("Permission revoked");
    const authorize = jest.fn().mockRejectedValue(denied);
    const execute = jest.fn();

    await expect(
      executeWithFinancialReceipt({
        manager,
        userId: 3,
        operation: "record_payment",
        context: { scope: "GROUP", groupId: 7, authorize },
        request: {
          key: "ae1e46b1-f118-465d-b348-26f223d92cc5",
          normalizedPayload: '{"amount":10}'
        },
        execute
      })
    ).rejects.toBe(denied);

    expect(authorize).toHaveBeenCalledWith({
      manager: transactionManager,
      userId: 3,
      groupId: 7
    });
    expect(transactionManager.query).toHaveBeenCalledTimes(1);
    expect(transactionManager.query).toHaveBeenCalledWith(
      expect.stringContaining("pg_advisory_xact_lock"),
      expect.any(Array)
    );
    expect(execute).not.toHaveBeenCalled();
  });
});
