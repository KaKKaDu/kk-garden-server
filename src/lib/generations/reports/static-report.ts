import type {
  GridDrawerElement,
  Nullable,
  WithId,
} from "@kk-garden/shared/types";
import { isSpritesheetAssetKey } from "@kk-garden/shared/assets";

export type StaticReportElement = WithId<GridDrawerElement>;

const compareStaticReportElements = (
  a: StaticReportElement,
  b: StaticReportElement,
): number => {
  if (a.index !== b.index) {
    return a.index - b.index;
  }

  if (a.cell.row !== b.cell.row) {
    return a.cell.row - b.cell.row;
  }

  if (a.cell.column !== b.cell.column) {
    return a.cell.column - b.cell.column;
  }

  const aInnerY = a.innerCoordinates?.y ?? 0;
  const bInnerY = b.innerCoordinates?.y ?? 0;

  if (aInnerY !== bInnerY) {
    return aInnerY - bInnerY;
  }

  const aInnerX = a.innerCoordinates?.x ?? 0;
  const bInnerX = b.innerCoordinates?.x ?? 0;

  if (aInnerX !== bInnerX) {
    return aInnerX - bInnerX;
  }

  if (a.spritesheetPath !== b.spritesheetPath) {
    return a.spritesheetPath.localeCompare(b.spritesheetPath);
  }

  if (a.id !== b.id) {
    return a.id.localeCompare(b.id);
  }

  const aWidth = a.sizes?.width ?? 0;
  const bWidth = b.sizes?.width ?? 0;

  if (aWidth !== bWidth) {
    return aWidth - bWidth;
  }

  const aHeight = a.sizes?.height ?? 0;
  const bHeight = b.sizes?.height ?? 0;

  if (aHeight !== bHeight) {
    return aHeight - bHeight;
  }

  if (a.element.x !== b.element.x) {
    return a.element.x - b.element.x;
  }

  if (a.element.y !== b.element.y) {
    return a.element.y - b.element.y;
  }

  if (a.element.width !== b.element.width) {
    return a.element.width - b.element.width;
  }

  if (a.element.height !== b.element.height) {
    return a.element.height - b.element.height;
  }

  const aDensity = a.element.density ?? 0;
  const bDensity = b.element.density ?? 0;

  if (aDensity !== bDensity) {
    return aDensity - bDensity;
  }

  return 0;
};

const generateVisualSignature = (element: StaticReportElement): string => {
  return [
    element.index,
    element.cell.row,
    element.cell.column,
    element.innerCoordinates?.x ?? 0,
    element.innerCoordinates?.y ?? 0,
    element.sizes?.width ?? 0,
    element.sizes?.height ?? 0,
    element.spritesheetPath,
    element.id,
    element.element.x,
    element.element.y,
    element.element.width,
    element.element.height,
    element.element.density ?? 0,
  ].join("|");
};

const parseNumber = (value: string, label: string): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${label} is not a number`);
  }
  return parsed;
};

const parseVisualSignature = (
  signature: string,
): Nullable<StaticReportElement> => {
  try {
    const segments: string[] = signature.split("|");
    if (segments.length !== 14) {
      throw new Error("Invalid signature segments");
    }
    const parsedIndex: number = parseNumber(segments[0], "Index");
    const parsedRow: number = parseNumber(segments[1], "Row");
    const parsedColumn: number = parseNumber(segments[2], "Column");
    const parsedInnerX: number = parseNumber(segments[3], "Inner X");
    const parsedInnerY: number = parseNumber(segments[4], "Inner Y");
    const parsedWidth: number = parseNumber(segments[5], "Width");
    const parsedHeight: number = parseNumber(segments[6], "Height");
    const parsedPath: string = segments[7];
    if (!isSpritesheetAssetKey(parsedPath)) {
      throw new Error("Spritesheet path is not a valid spritesheet asset key");
    }
    const parsedId: string = segments[8];
    const parsedElementX: number = parseNumber(segments[9], "Element X");
    const parsedElementY: number = parseNumber(segments[10], "Element Y");
    const parsedElementWidth: number = parseNumber(
      segments[11],
      "Element width",
    );
    const parsedElementHeight: number = parseNumber(
      segments[12],
      "Element height",
    );
    const parsedDensity: number = parseNumber(segments[13], "Element density");
    return {
      index: parsedIndex,
      cell: {
        row: parsedRow,
        column: parsedColumn,
      },
      element: {
        x: parsedElementX,
        y: parsedElementY,
        width: parsedElementWidth,
        height: parsedElementHeight,
        density: parsedDensity,
      },
      innerCoordinates: {
        x: parsedInnerX,
        y: parsedInnerY,
      },
      sizes: {
        width: parsedWidth,
        height: parsedHeight,
      },
      spritesheetPath: parsedPath,
      id: parsedId,
    };
  } catch {
    return null;
  }
};

export const generateStaticReport = (
  elements: StaticReportElement[],
): string => {
  const copy: StaticReportElement[] = [...elements];
  const sorted: StaticReportElement[] = copy.sort(compareStaticReportElements);
  const unique: string[] = [];
  let previousSignature: Nullable<string> = null;

  sorted.forEach((el: StaticReportElement): void => {
    const signature: string = generateVisualSignature(el);

    if (signature !== previousSignature) {
      unique.push(signature);
      previousSignature = signature;
    }
  });

  return unique.join("--");
};

export const combineStaticReports = (reports: string[]): string => {
  const reportElements: StaticReportElement[] = [];
  reports.forEach((report: string): void => {
    const reportParsed: StaticReportElement[] = [];
    report.split("--").forEach((signature: string): void => {
      const parsed: Nullable<StaticReportElement> =
        parseVisualSignature(signature);
      if (parsed) {
        reportParsed.push(parsed);
      }
    });
    reportElements.push(...reportParsed);
  });

  return generateStaticReport(reportElements);
};

export const logStaticReport = (report: string): void => {
  // eslint-disable-next-line no-console
  console.log(report.split("--").join("\n"));
};
