import {
  MAX_INSTALLMENTS,
  amountInCents,
  calendarDate,
  installmentSchedule,
  monthlyDate
} from "./installment-schedule";

describe("Installment schedule", () => {
  it("distributes cents without changing the total", () => {
    expect(
      installmentSchedule({
        total: 100,
        count: 3,
        firstDate: "2026-01-31"
      }).map((row) => row.amount)
    ).toEqual([33.34, 33.33, 33.33]);
    const counts = Array.from(
      { length: MAX_INSTALLMENTS - 1 },
      (_, index) => index + 2
    );
    for (const count of counts) {
      const rows = installmentSchedule({
        total: 9876.53,
        count,
        firstDate: "2026-01-31"
      });
      expect(
        rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0)
      ).toBe(987653);
    }
  });
  it("retains the original day across shorter months and leap years", () => {
    expect(
      installmentSchedule({ total: 3, count: 3, firstDate: "2028-01-31" }).map(
        (row) => row.transactionDate.toISOString().slice(0, 10)
      )
    ).toEqual(["2028-01-31", "2028-02-29", "2028-03-31"]);
    expect(
      monthlyDate({ firstDate: "2026-12-30", offset: 2 })
        .toISOString()
        .slice(0, 10)
    ).toBe("2027-02-28");
    expect(
      monthlyDate({ firstDate: "2026-01-29", offset: 2 })
        .toISOString()
        .slice(0, 10)
    ).toBe("2026-03-29");
  });
  it.each([0, -1, 0.001, 1.234, NaN, Infinity, 100000000])(
    "rejects invalid money %s",
    (amount) => expect(() => amountInCents({ amount })).toThrow()
  );
  it.each([0, 1, 2.5, 121, NaN])("rejects invalid count %s", (count) =>
    expect(() =>
      installmentSchedule({ total: 10, count, firstDate: "2026-01-01" })
    ).toThrow()
  );
  it.each([
    "2026-02-29",
    "2026-04-31",
    "2026-13-01",
    "invalid",
    "2026-01-01T00:00:00Z",
    "0001-01-01"
  ])("rejects invalid calendar date %s", (date) =>
    expect(() => calendarDate({ value: date })).toThrow()
  );
  it("supports cent-sized installments and rejects zero-valued installments", () => {
    expect(
      installmentSchedule({
        total: 0.02,
        count: 2,
        firstDate: "2026-01-01"
      }).map((row) => row.amount)
    ).toEqual([0.01, 0.01]);
    expect(() =>
      installmentSchedule({ total: 0.02, count: 3, firstDate: "2026-01-01" })
    ).toThrow();
    expect(() =>
      installmentSchedule({ total: 120, count: 120, firstDate: "9998-01-01" })
    ).toThrow();
    expect(amountInCents({ amount: 99999999.99 })).toBe(9999999999);
  });

  it("accepts an emitted installment day again as a schedule anchor", () => {
    const [, last] = installmentSchedule({
      total: 2,
      count: 2,
      firstDate: "9998-12-31"
    });
    const date = last.transactionDate.toISOString().slice(0, 10);
    expect(date).toBe("9999-01-31");
    expect(monthlyDate({ firstDate: date, offset: 0 })).toEqual(
      last.transactionDate
    );
  });
});
