---
title: Cryptographic proofs and signatures
repository: server
chapter: implementation
order: 300
files:
  - src/services/crypto/
  - src/services/crud/signature/
  - scripts/signature-key-pair.ts
related:
  - server/src/lib/generations/reports/documentation.md
---

# Cryptographic proofs and signatures

## What was done

A garden belongs to one person. To make this more than a line in a database, the server adds proofs that can be
checked later. If anyone changes the saved data, the check fails. This module creates the proofs and checks them.

## How it works

Ownership consists of three records, and each one protects something different.

| Record        | What it says                                       | How it is protected                                     |
| ------------- | -------------------------------------------------- | ------------------------------------------------------- |
| Visualisation | What the garden looks like                         | Its ID is a hash of the garden, made with a secret key. |
| Signature     | This garden is a unique item, created at this time | A proof over its value, the garden's ID and the time.   |
| Ownership     | This item belongs to this user, since this time    | A proof over the user, the signature and the time.      |

**Creating a signature**

1. The server checks that the garden exists, that it has no signature yet, and that its hash is still correct.
2. It creates a new signature with a unique value.
3. It puts the protected fields into one text, in a fixed order, and signs the text with the private key.
4. It saves the signature together with the proof.

**Checking a proof**

The server builds the same text from the saved record and checks the proof with the public key. If a protected field or the
proof was changed, the check fails.

The keys are an Ed25519 pair. The script `signature-key-pair.ts` creates them, and the server reads them from its
configuration.

## Why it was done this way

Whoever can write to the database could otherwise give a garden to another user by changing one field. With the proofs,
they would also need the private key, which is not in the database.

| Decision                                      | Reason                                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Three records instead of one                  | Each record has one purpose. A garden could later be passed to another user by replacing only the ownership. |
| Two keys instead of one secret                | Checking needs only the public key, so it could later be done outside the server.                            |
| The protected fields are put in a fixed order | The same record always gives the same text, so a correct proof never fails by accident.                      |
| One service for both kinds of proof           | Signing is written once. Each kind only says which fields it protects.                                       |

## Connections

- **Uses:** the visualisations, the database access and the server's configuration.
- **Used by:** the assignment of gardens, the ownership verification and garden sharing.

## Limits

- There is one key pair. If it is replaced, the proofs created before can no longer be checked.
- The proofs show that a record was changed, but they can't restore it.
