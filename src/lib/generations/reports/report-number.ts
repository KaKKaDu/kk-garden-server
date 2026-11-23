export const parseReportInteger = (value: string, label: string): number => {
  const parsed = Number(value);
  if (value.trim().length === 0 || !Number.isInteger(parsed)) {
    throw new Error(`${label} is not an integer`);
  }
  return parsed;
};
