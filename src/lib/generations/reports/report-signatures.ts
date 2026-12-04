import type { Nullable } from "@kk-garden/shared/types";

const signatureSeparator = "--";

export const joinUniqueSignatures = <T>(
  elements: T[],
  compare: (a: T, b: T) => number,
  generateSignature: (element: T) => string,
): string => {
  const sorted: T[] = [...elements].sort(compare);
  const unique: string[] = [];
  let previousSignature: Nullable<string> = null;

  sorted.forEach((element: T): void => {
    const signature: string = generateSignature(element);

    if (signature !== previousSignature) {
      unique.push(signature);
      previousSignature = signature;
    }
  });

  return unique.join(signatureSeparator);
};

export const parseReports = <T>(
  reports: string[],
  parseSignature: (signature: string) => Nullable<T>,
): T[] => {
  return reports.flatMap((report: string): T[] =>
    report
      .split(signatureSeparator)
      .map(parseSignature)
      .filter((element: Nullable<T>): element is T => Boolean(element)),
  );
};
