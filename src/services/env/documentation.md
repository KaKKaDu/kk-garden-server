---
title: Configuration and environment
repository: server
chapter: implementation
order: 220
files:
  - env-vars/env.schema.ts
  - scripts/check.ts
  - scripts/env-validate.ts
  - scripts/generate-visualisation-hash-secret.ts
  - scripts/signature-key-pair.ts
  - src/services/env/
related:
  - server/src/lib/routes/documentation.md
---

# Configuration and environment

## What was done

The server needs settings that differ between a developer's computer and the real application, such as
the database address, and secrets that must never be published, such as keys. This module describes these
settings, checks them before the server starts and gives the rest of the code one way to read them.

## How it works

Settings are environment variables. `env.schema.ts` lists them and says what each must look like.

| Group            | What the settings are for                                                |
| ---------------- | ------------------------------------------------------------------------ |
| Database         | Address and name of the MongoDB database                                 |
| Garden identity  | The secret for garden IDs, and the key pair that signs ownership proofs  |
| Sign-in          | The authentication secret and address, and the Google and GitHub sign-in |
| Client and email | The allowed client addresses, and the email sender                       |
| File storage     | The Cloudflare R2 account that stores avatars                            |
| Payments         | Whether test payments are allowed                                        |

1. `env-validate.ts` compares the variables with the schema. It runs before the server starts or is built, and
   before each commit. If a variable is missing or wrong, it stops.
2. While the server runs, the code reads a variable through `EnvService`. It accepts only names that are in
   the schema, so a misspelled name is found by the type check.

Two scripts create new secrets: `generate-visualisation-hash-secret.ts` makes the secret for garden IDs, and
`signature-key-pair.ts` makes the Ed25519 key pair for the ownership proofs. `check.ts` formats the code
and runs the lint and type checks.

## Why it was done this way

The secrets protect the ownership of the gardens. With the signing key, someone could create a proof for a
garden they do not own, so the keys stay out of the code and are read in one place.

| Decision                                   | Reason                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| Settings are checked before the start      | A missing key is found at once, and not later when a user needs it.                |
| Secrets come from the environment          | They are not stored in the repository, where everyone with access could read them. |
| The secrets have a minimum length          | A short secret could be guessed.                                                   |
| Keys are created by scripts                | They are random and have the right format, with no manual work.                    |
| The storage address must match the account | A typing mistake cannot send avatars to another account.                           |

## Connections

- **Uses:** Zod and the dotenv package.
- **Used by:** the services that connect to the database, sign proofs, send emails, store avatars and take
  payments, and the server's startup.

## Limits

- The server has no way to replace a secret while it runs. After a change it must be restarted.
- If the secret for garden IDs changes, existing gardens no longer match their IDs.
