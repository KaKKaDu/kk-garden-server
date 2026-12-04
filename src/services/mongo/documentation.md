---
title: Database access and Mongo schemas
repository: server
chapter: implementation
order: 230
files:
  - src/schemas/models/
  - src/services/mongo/
  - src/types/mongo.types.ts
related:
  - shared/src/schemas/documentation.md
  - server/src/services/env/documentation.md
---

# Database access and Mongo schemas

## What was done

The application stores its data in MongoDB, a database that keeps records as documents. This module
connects to it, describes the structure of every stored record and gives the other services one way to
work with the database.

## How it works

1. `MongoRepository` opens the connection the first time it is needed and keeps using it.
2. `MongoService.execute` runs a piece of database work. Whether it succeeds or fails, the caller gets a
   result of the same form, and the result is logged.
3. A record is checked by two schemas. Mongoose checks it when it is written. The Zod schema from the shared
   package checks it when it is read, and for most records also before it is first saved.
4. `transactional` prepares an operation that can take part in a transaction. A transaction is a group of
   changes that either all succeed or all fail. When an operation runs on its own, `.direct` calls it without
   one.

The rules that protect the data are also in the database:

| Rule                                                  | Where                                          |
| ----------------------------------------------------- | ---------------------------------------------- |
| A user owns one garden                                | `userId` is unique in the ownerships           |
| A garden has one signature, and a signature one owner | `visualisationId` and `signatureId` are unique |
| A person is paid for only once                        | A unique index over paid payments              |
| A garden is shared once with each person              | The owner and viewer are unique together       |
| Unchosen gardens disappear                            | Pending gardens are deleted after 72 hours     |

## Why it was done this way

The uniqueness of a garden must not depend on the code being free of mistakes. If two requests arrive at
the same moment, only the database can reliably refuse one of them.

| Decision                                | Reason                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| MongoDB                                 | A garden is a document with lists of elements, and it is always read and saved as a whole. |
| Unknown fields are refused              | A misspelled field causes an error instead of being stored or lost.                        |
| Data is checked when it is read         | A record that was changed outside the application is noticed at once.                      |
| Database work goes through one function | The connection, the errors and the log are handled in the same way everywhere.             |
| Uniqueness is a rule of the database    | It holds even when two requests arrive at the same time.                                   |

## Connections

- **Uses:** the configuration, the shared schemas and types, Mongoose and MongoDB.
- **Used by:** all services that store data.

## Limits

- Transactions need a MongoDB server that supports them, such as a replica set.
- The checks in the shared schemas and the Mongoose schemas are written separately, so a new field must be
  added to both.
