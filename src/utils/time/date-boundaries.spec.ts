import { normalizeText } from "../normalize-text.util";
import { formatStartAndEndDates } from "./format-start-and-end-dates";
import { getLastAndCurrentDates } from "./get-last-and-current-dates";

describe("UTC date boundaries", () => {
  afterEach(() => jest.useRealTimers());

  it("uses midnight through the last millisecond of the UTC day", () => {
    const date = new Date("2025-05-01T22:00:00-03:00");
    expect(formatStartAndEndDates(date)).toEqual({
      startDate: new Date("2025-05-02T00:00:00.000Z"),
      endDate: new Date("2025-05-02T23:59:59.999Z")
    });
    expect(formatStartAndEndDates()).toBeNull();
  });

  it("bounds the current and preceding month across a year boundary", () => {
    jest.useFakeTimers({ now: new Date("2025-01-15T15:00:00Z") });
    expect(getLastAndCurrentDates()).toEqual({
      currentMonthStart: new Date("2025-01-01T00:00:00.000Z"),
      currentMonthEnd: new Date("2025-01-31T23:59:59.999Z"),
      lastMonthStart: new Date("2024-12-01T00:00:00.000Z"),
      lastMonthEnd: new Date("2024-12-31T23:59:59.999Z")
    });
  });
});

it("normalizes text for accent-insensitive searches", () => {
  expect(normalizeText("  SÃO Paulo  ")).toBe("sao paulo");
});
