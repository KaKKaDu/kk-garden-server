import { Mongoose, type Schema } from "mongoose";

const mongoose = new Mongoose();
let modelCount = 0;

export const validate = (schema: Schema, document: object): string[] => {
  modelCount += 1;
  const Model = mongoose.model(`TestModel${modelCount}`, schema);
  const error = new Model(document).validateSync();
  return error ? Object.keys(error.errors) : [];
};

export const build = (schema: Schema, document: object): unknown => {
  modelCount += 1;
  const Model = mongoose.model(`TestModel${modelCount}`, schema);
  return new Model(document);
};

export const indexNames = (schema: Schema): string[] =>
  schema.indexes().map(([, options]) => String(options.name ?? ""));

export const element = { x: 0, y: 0, width: 32, height: 32 };
export const tile = {
  id: "tile-1",
  spritesheetPath: "tiles-spritesheet",
  element,
  cell: { row: 0, column: 0 },
  index: 0,
};
export const sprite = {
  sprite: {
    key: "regular-tree",
    fps: 2,
    animation: ["frame-1"],
    framesReference: "tree-set",
  },
  cell: { row: 1, column: 1 },
};
export const gardenData = {
  staticData: { tiles: [tile], stones: [] },
  animatedData: {
    spritesheetSets: {
      "tree-set": {
        key: "tree-set",
        path: "animation-spritesheet",
        map: { "frame-1": element },
      },
    },
    trees: [sprite],
    bushes: [],
  },
};
