---
title: Garden reports
repository: server
chapter: implementation
order: 290
files:
  - src/lib/generations/reports/
related:
  - server/src/lib/generations/documentation.md
---

# Garden reports

## What was done

A garden is a list of hundreds of sprites. To tell whether two gardens are the same, or whether a saved garden was
changed, the server needs one short value that stands for the whole garden. This module is the first step: it writes the
garden down as one text that always looks the same for the same garden. The server then calculates the garden's hash
from this text.

## How it works

1. Every sprite becomes one line of text, called a signature. It holds everything that affects the picture: the cell,
   the exact place, the size, the spritesheet and the position of the sprite in it. For trees and bushes it also holds
   the animation, its speed and all its frames.
2. The signatures are sorted by place, so the order in which the sprites were stored doesn't matter.
3. If two signatures are the same, only one is kept.
4. Ground, paths, decorations and stones form the first part of the report. Trees and bushes form the second.

The visualisation service calculates the hash from the report and a secret key. The hash becomes the garden's ID.

## Why it was done this way

Ownership of a garden only makes sense if the garden can't be changed unnoticed and can't exist twice.

| Decision                                                | Reason                                                                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| The hash is made from a report, not from the saved data | The same garden can be saved with its sprites in a different order. The report stays the same. |
| The report describes what is visible                    | Two gardens that look the same get the same ID, so the second one can't be saved.              |
| The hash uses a secret key                              | Nobody outside the server can calculate a valid ID for a garden they made up.                  |

## Connections

- **Uses:** the sprite catalogue from the shared package.
- **Used by:** the garden generators and the visualisation service, which creates and checks the IDs.

## Limits

- The format of the report can't be changed without changing the IDs of all saved gardens.
- A sprite whose signature can't be read is left out of the report without an error.
