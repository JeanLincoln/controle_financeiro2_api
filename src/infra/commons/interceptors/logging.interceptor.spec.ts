import { Logger, NotFoundException } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { firstValueFrom, of, throwError } from "rxjs";
import { LoggingInterceptor } from "./logging.interceptor";

function context() {
  class TransactionController {}
  return new ExecutionContextHost(
    [
      {
        method: "GET",
        url: "/transaction/1744?filter=dados-privados",
        user: { firstName: "Ana", lastName: "Silva", id: 1744 }
      },
      { statusCode: 200 }
    ],
    TransactionController,
    function findById() {}
  );
}

describe("LoggingInterceptor", () => {
  afterEach(() => jest.restoreAllMocks());

  it("correlates the start and completion without logging request data", async () => {
    const log = jest
      .spyOn(Logger.prototype, "log")
      .mockImplementation(() => undefined);
    const interceptor = new LoggingInterceptor();
    const response = { status: "ok" };

    await expect(
      firstValueFrom(
        interceptor.intercept(context(), { handle: () => of(response) })
      )
    ).resolves.toBe(response);
    const [start, finish] = log.mock.calls.map(([message]) => String(message));
    const label = start.split(" - ")[0];
    expect(label).toMatch(
      /^\[[a-f0-9-]+\] GET TransactionController.findById$/
    );
    expect(finish).toMatch(new RegExp(` - 200 in \\d+ms$`));
    expect(finish.startsWith(label)).toBe(true);
    expect(start.slice(start.indexOf("]") + 1)).not.toMatch(
      /filter|dados-privados|Ana|1744/
    );
  });

  it.each([
    [new NotFoundException("recurso privado"), 404, "recurso privado"],
    [new Error("detalhe interno"), 500, "Internal Server Error"]
  ])(
    "logs the status and preserves the public error contract for %p",
    async (error, status, message) => {
      jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      const errorLog = jest
        .spyOn(Logger.prototype, "error")
        .mockImplementation(() => undefined);

      await expect(
        firstValueFrom(
          new LoggingInterceptor().intercept(context(), {
            handle: () => throwError(() => error)
          })
        )
      ).rejects.toMatchObject({ status, message });
      expect(errorLog).toHaveBeenCalledWith(
        expect.stringMatching(
          new RegExp(
            `GET TransactionController.findById - ${status} in \\d+ms$`
          )
        )
      );
      expect(errorLog.mock.calls.flat().join(" ")).not.toMatch(
        /Ana|filter|recurso privado|detalhe interno/
      );
    }
  );
});
