import { isSpritesheetAssetKey } from "@kk-garden/shared/assets";
import {
  isSpritesheetSetKey,
  type Nullable,
  type SpriteData,
  type SpritesheetElement,
  type SpritesheetSetDto,
  type SpritesheetSetKey,
} from "@kk-garden/shared/types";
import { parseReportInteger } from "@lib/generations/reports/report-number.ts";

export const generateFramesSignature = (
  frames: SpritesheetSetDto,
): string[] => {
  const sortedFrames: [string, SpritesheetElement][] = Object.entries(
    frames.map,
  ).sort(([leftKey], [rightKey]): number => leftKey.localeCompare(rightKey));

  return [
    frames.path,
    String(sortedFrames.length),
    ...sortedFrames.flatMap(
      ([frameKey, frame]: [string, SpritesheetElement]): string[] => [
        frameKey,
        String(frame.x),
        String(frame.y),
        String(frame.width),
        String(frame.height),
        String(frame.density ?? 0),
      ],
    ),
  ];
};

export type AnimatedReportElement = Pick<SpriteData, "cell" | "coordinates"> & {
  id: string;
  spriteSetKey: SpritesheetSetKey;
  animation: string[];
  fps: number;
  frames: SpritesheetSetDto;
};

export const animatedReportElementsFromSpriteData = (
  sprites: SpriteData[],
): AnimatedReportElement[] => {
  return sprites.map((sprite: SpriteData): AnimatedReportElement => {
    const { cell, coordinates } = sprite;
    const frames: SpritesheetSetDto = sprite.sprite.frames.toDto();
    return {
      id: sprite.sprite.key,
      spriteSetKey: sprite.sprite.frames.id,
      animation: sprite.sprite.animation,
      fps: sprite.sprite.fps,
      frames,
      cell,
      coordinates,
    };
  });
};

const getAnimationString = (animation: string[]): string => {
  return animation.join("__");
};

const parseAnimationString = (animationString: string): string[] => {
  return animationString.split("__");
};

const compareAnimatedReportElements = (
  a: AnimatedReportElement,
  b: AnimatedReportElement,
): number => {
  if (a.cell.row !== b.cell.row) {
    return a.cell.row - b.cell.row;
  }

  if (a.cell.column !== b.cell.column) {
    return a.cell.column - b.cell.column;
  }

  const aInnerY: number = a.coordinates?.y ?? 0;
  const bInnerY: number = b.coordinates?.y ?? 0;

  if (aInnerY !== bInnerY) {
    return aInnerY - bInnerY;
  }

  const aInnerX: number = a.coordinates?.x ?? 0;
  const bInnerX: number = b.coordinates?.x ?? 0;

  if (aInnerX !== bInnerX) {
    return aInnerX - bInnerX;
  }

  if (a.spriteSetKey !== b.spriteSetKey) {
    return a.spriteSetKey.localeCompare(b.spriteSetKey);
  }

  if (a.id !== b.id) {
    return a.id.localeCompare(b.id);
  }

  const aAnimationString: string = getAnimationString(a.animation);
  const bAnimationString: string = getAnimationString(b.animation);

  if (aAnimationString !== bAnimationString) {
    return aAnimationString.localeCompare(bAnimationString);
  }

  if (a.fps !== b.fps) {
    return a.fps - b.fps;
  }

  return generateFramesSignature(a.frames)
    .join("|")
    .localeCompare(generateFramesSignature(b.frames).join("|"));
};

const generateVisualSignature = (element: AnimatedReportElement): string => {
  return [
    element.cell.column,
    element.cell.row,
    element.coordinates?.x ?? 0,
    element.coordinates?.y ?? 0,
    element.spriteSetKey,
    element.id,
    getAnimationString(element.animation),
    element.fps,
    ...generateFramesSignature(element.frames),
  ].join("|");
};

const parseVisualSignature = (
  signature: string,
): Nullable<AnimatedReportElement> => {
  try {
    const segments: string[] = signature.split("|");
    if (segments.length < 10) {
      throw new Error("Invalid signature segments");
    }
    const parsedColumn: number = parseReportInteger(segments[0], "Column");
    const parsedRow: number = parseReportInteger(segments[1], "Row");
    const parsedInnerX: number = parseReportInteger(segments[2], "Inner X");
    const parsedInnerY: number = parseReportInteger(segments[3], "Inner Y");
    const parsedSetKey: string = segments[4];
    if (!isSpritesheetSetKey(parsedSetKey)) {
      throw new Error("Spritesheet set key is not valid");
    }
    const parsedId: string = segments[5];
    const parsedAnimation: string[] = parseAnimationString(segments[6]);
    const parsedFps: number = parseReportInteger(segments[7], "FPS");
    const parsedSpritesheetPath: string = segments[8];
    if (!isSpritesheetAssetKey(parsedSpritesheetPath)) {
      throw new Error("Spritesheet path is not a valid spritesheet asset key");
    }
    const parsedFrameCount: number = parseReportInteger(
      segments[9],
      "Frame count",
    );
    if (parsedFrameCount < 0) {
      throw new Error("Frame count is not a non-negative integer");
    }
    if (segments.length !== 10 + parsedFrameCount * 6) {
      throw new Error("Invalid frame signature segments");
    }

    const parsedFrames: Record<string, SpritesheetElement> = {};
    for (
      let frameIndex: number = 0;
      frameIndex < parsedFrameCount;
      frameIndex++
    ) {
      const segmentIndex: number = 10 + frameIndex * 6;
      const frameKey: string = segments[segmentIndex];
      if (Object.hasOwn(parsedFrames, frameKey)) {
        throw new Error(`Frame ${frameKey} is repeated`);
      }

      const x: number = parseReportInteger(
        segments[segmentIndex + 1],
        `Frame ${frameKey} X`,
      );
      const y: number = parseReportInteger(
        segments[segmentIndex + 2],
        `Frame ${frameKey} Y`,
      );
      const width: number = parseReportInteger(
        segments[segmentIndex + 3],
        `Frame ${frameKey} width`,
      );
      const height: number = parseReportInteger(
        segments[segmentIndex + 4],
        `Frame ${frameKey} height`,
      );
      const density: number = parseReportInteger(
        segments[segmentIndex + 5],
        `Frame ${frameKey} density`,
      );
      parsedFrames[frameKey] = { x, y, width, height, density };
    }

    return {
      id: parsedId,
      cell: {
        row: parsedRow,
        column: parsedColumn,
      },
      coordinates: {
        x: parsedInnerX,
        y: parsedInnerY,
      },
      spriteSetKey: parsedSetKey,
      animation: parsedAnimation,
      fps: parsedFps,
      frames: {
        key: parsedSetKey,
        path: parsedSpritesheetPath,
        map: parsedFrames,
      },
    };
  } catch {
    return null;
  }
};

export const generateAnimatedReport = (
  elements: AnimatedReportElement[],
): string => {
  const copy: AnimatedReportElement[] = [...elements];
  const sorted: AnimatedReportElement[] = copy.sort(
    compareAnimatedReportElements,
  );
  const unique: string[] = [];
  let previousSignature: Nullable<string> = null;

  sorted.forEach((el: AnimatedReportElement): void => {
    const signature: string = generateVisualSignature(el);

    if (signature !== previousSignature) {
      unique.push(signature);
      previousSignature = signature;
    }
  });

  return unique.join("--");
};

export const combineAnimatedReports = (reports: string[]): string => {
  const reportElements: AnimatedReportElement[] = [];
  reports.forEach((report: string): void => {
    const reportParsed: AnimatedReportElement[] = [];
    report.split("--").forEach((signature: string): void => {
      const parsed: Nullable<AnimatedReportElement> =
        parseVisualSignature(signature);
      if (parsed) {
        reportParsed.push(parsed);
      }
    });
    reportElements.push(...reportParsed);
  });
  return generateAnimatedReport(reportElements);
};

export const logAnimatedReport = (report: string): void => {
  // eslint-disable-next-line no-console
  console.log(report.split("--").join("\n"));
};
