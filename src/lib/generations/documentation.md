---
title: Garden generation
repository: server
chapter: implementation
order: 280
files:
  - src/lib/generations/generations-config.ts
  - src/lib/generations/generate/
  - src/lib/generations/grid-simulator/
  - src/lib/generations/path-simulator/
  - src/lib/generations/tile-simulator/
related:
  - shared/src/constants/documentation.md
  - shared/src/spritesheet-set/documentation.md
---

# Garden generation

## What was done

This module creates the gardens. Every time it runs, it makes a new random garden: grass, flowers, one path from
edge to edge, trees, bushes and stones. The result is a list of sprites and their places, not an image.

## How it works

The garden is built in layers, and each layer has its own generator.

1. **Grass** fills all 17 × 17 cells.
2. **Decorations.** A quarter of the cells may get up to two flowers or tufts of grass.
3. **Path.** It starts at a random place on the edge and moves one cell at a time until it reaches an edge again.
4. **Trees, bushes and stones** are placed on free cells.

Three simulators help the generators. They keep track of what is already taken, without drawing anything.

| Simulator       | What it answers                                                    | Used for                    |
| --------------- | ------------------------------------------------------------------ | --------------------------- |
| `GridSimulator` | Which cells of the garden are free?                                | Path, trees, bushes, stones |
| `PathSimulator` | Where does the next step lead, and which cells does the path join? | Path                        |
| `TileSimulator` | Where inside one cell is there room for a small drawing?           | Decorations, small stones   |

**How the path is chosen**

- Going straight is much more likely than turning.
- The path never turns the same way twice in a row, so it doesn't run in circles.
- It can't reach an edge during its first 15 steps, so it always crosses a good part of the garden.
- When the route is ready, each cell gets a path tile that joins its neighbours.

**How objects are spread**

First each kind of object gets its number. The settings give a range and a density. The density picks a target inside
the range, and the final number is chosen at random up to 15% of the range away from the target, rounded up so that
there is always some spread. With the current settings a garden gets 10 to 12 trees, 8 to 10 bushes and 8 to 10 stones.

The first tree, bush or stone stands on a random free cell. For each next one, every free cell gets a score. Cells
far from the objects already placed, with no such object right next to them, score higher and are chosen more often.

Trees are larger than one cell, so they have their own grid of 8 × 8 larger cells. When a new grid is made from an
older one, the taken cells are converted to the new size. This is how trees stay off the path.

Stones are cut from one spritesheet. One stone is picked for each cell and is used both for the saved name and for the
picture. A stone smaller than the cell gets a random free spot inside it from `TileSimulator`. A stone larger than the
cell is skipped.

## Why it was done this way

A garden should be unique, but it should also look as if someone planned it. Random choice alone would give paths
that lead nowhere and trees standing on them.

| Decision                                        | Reason                                                                     |
| ----------------------------------------------- | -------------------------------------------------------------------------- |
| Gardens are generated on the server             | Users can't change the result before it is saved and signed.               |
| Chances instead of fixed patterns               | Every garden is different, and the settings still decide the overall look. |
| One generator for each layer                    | The path or the trees can be changed without touching the other layers.    |
| The simulators are separate from the generators | The rules about free space are written once and used by several layers.    |
| All settings are in `generations-config.ts`     | The look of the gardens can be adjusted in one place.                      |

## Connections

- **Uses:** the simulation constants and the sprite catalogue from the shared package.
- **Used by:** the request that generates gardens, which saves them for the user to choose from. The size of the grid
  is also sent with every saved or shared garden, so that the client can draw it.

## Limits

- Bushes and stones avoid the path but not the trees, so a tree can cover them. This is intended.
- Gardens generated before the fix keep exactly 11 trees, 9 bushes and 9 stones, and about half of their stones are
  saved under the other stone's name. They are drawn correctly, because the client draws the picture data, not the name.
