export const getLastAndCurrentDates = () => {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const currentMonthStart = new Date(Date.UTC(year, month, 1));
  const currentMonthEnd = new Date(Date.UTC(year, month + 1, 1) - 1);
  const lastMonthStart = new Date(Date.UTC(year, month - 1, 1));
  const lastMonthEnd = new Date(currentMonthStart.getTime() - 1);

  return {
    currentMonthStart,
    currentMonthEnd,
    lastMonthStart,
    lastMonthEnd
  };
};
