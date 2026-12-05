---
title: Ownership assignment
repository: server
chapter: implementation
order: 320
files:
  - src/routes/assign/assign-root.route.ts
  - src/routes/assign/assign.routes.ts
  - src/services/crud/ownership/
  - src/services/transactions/ownership-creation/
related:
  - server/src/services/crud/visualisation-pending/documentation.md
  - server/src/services/crypto/documentation.md
  - server/src/services/crud/garden-payment/documentation.md
---

# Ownership assignment

## What was done

This is the moment a garden becomes someone's. When the user confirms their choice, the server saves the garden, gives it
a signature, records the user as its owner and marks the payment as used.

## How it works

All steps run in one transaction. If one of them fails, nothing is saved.

1. The server checks that the account exists and is not being deleted.
2. It looks for a payment that is paid and not used yet. Without one, the user gets an error.
3. It takes the chosen garden from the user's group of generated gardens and saves it as final. It then checks the
   garden's hash once more.
4. It creates the signature for the garden.
5. It creates the ownership with its proof. A user can own one garden, and a garden can have one owner.
6. It links the payment to the new ownership, so the same payment can't be used again.

## Why it was done this way

| Decision                                           | Reason                                                                                          |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| One transaction for all steps                      | A garden is never saved without an owner, and a payment is never used without a garden.         |
| The payment is checked inside the transaction      | Two requests at the same time can't use one payment for two gardens.                            |
| One owner and one garden, enforced by the database | Even if two requests pass the checks at the same time, the database lets only one of them save. |
| The client only names the chosen garden            | The garden itself comes from the server's own copy.                                             |

## Connections

- **Uses:** the generated gardens, the signatures and proofs, the payments, the users and the account deletion.
- **Used by:** the ownership verification, garden sharing and the client's assignment page.

## Limits

- A user can't give up a garden or pass it to someone else. The data model would allow a transfer later.
