---
title: Ownership verification
repository: server
chapter: implementation
order: 330
files:
  - src/routes/verify/
  - src/services/transactions/ownership-verification/
related:
  - server/src/services/crypto/documentation.md
  - server/src/services/crud/ownership/documentation.md
---

# Ownership verification

## What was done

A user can check at any time that their garden is really theirs and that nobody has changed it. The server runs seven
checks and shows the result of each one, together with a percentage.

## How it works

| Check                          | What it confirms                                   |
| ------------------------------ | -------------------------------------------------- |
| The user exists                | The account is there.                              |
| The ownership exists           | The user has a garden.                             |
| The signature exists           | The garden's signature is there.                   |
| The visualisation exists       | The garden itself is there.                        |
| The ownership proof is valid   | Nobody changed who owns the garden, or since when. |
| The signature proof is valid   | Nobody changed the signature.                      |
| The visualisation is unchanged | The garden's content still matches its hash.       |

The checks depend on each other. If a record is missing, the checks that need it are marked as blocked instead of
failed, so the user can see where the chain breaks. The percentage counts the checks that passed. The garden is fully
verified only when all seven pass.

All records are read in one transaction, so they come from the same moment.

The check is only for the signed-in user. The route takes the user from the session. The request body still carries a
`userId` because the shared request schema requires it, and any ID other than the signed-in user's own gets 403.

## Why it was done this way

Ownership of a digital garden is only worth something if the owner can see the proof. A single yes or no would hide what
went wrong. Seven separate checks show which record was changed or lost.

| Decision                                   | Reason                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| Blocked is different from failed           | A missing signature doesn't mean the garden was changed, only that it can't be checked. |
| A percentage next to the checks            | The result can be understood at a glance.                                               |
| The proofs are checked with the public key | The same check could later run outside the server.                                      |
| Only the signed-in user can be checked     | Otherwise anyone could find out whether an account exists and whether it has a garden.  |

## Connections

- **Uses:** the users, the ownership, the signatures, the visualisations and the proofs.
- **Used by:** the client's verification page.

## Limits

- The check shows that a record was changed, but not when or by whom.
- The `userId` field in the request is no longer needed; it can be dropped at the next shared release.
