---
title: Account deletion
repository: server
chapter: implementation
order: 350
files:
  - src/routes/account/
  - src/services/account-deletion/
related:
  - server/src/services/crud/ownership/documentation.md
  - server/src/services/crud/profile/documentation.md
  - server/src/services/crud/garden-sharing/documentation.md
---

# Account deletion

## What was done

A user can delete their own account. Deletion removes the account, its sign-in records, its garden, its profile and its
sharing links in one step, and leaves a small "tombstone" record behind. The tombstone stops a deleted account from
being used again, even by a request that was already on its way when the account was deleted.

## How it works

1. The user sends `DELETE /account` with the body `{ "confirmation": "DELETE" }`. The route needs a signed-in session
   that was created in the last 5 minutes. An older session gets 403, and the client asks the user to sign in again.
2. The server reads the account, the profile and any avatar uploads. If the account does not exist, the answer is 404.
3. Every avatar picture the account owns is put on the avatar cleanup queue. The cleanup job removes a picture only when
   no profile uses it any more, so a deletion that fails later does not break the profile picture.
4. Everything else happens in one database transaction:
   - The account is read again. If it changed since step 2, the answer is 409 and the user can retry.
   - The garden is removed: the ownership record, its signatures, the garden pictures they point to, and any gardens
     generated for the user that were never claimed. Each record type is removed by its own repository.
   - The user's own payments are removed. Gift payments stay as records: the user's id is removed from them, and a
     gift the user received and had already turned into a garden is marked as "garden deleted".
   - The profile code is cancelled and all sharing requests and access grants that involve the user are removed.
   - The profile is removed.
   - Sign-in sessions, linked sign-in accounts, passkeys and pending e-mail codes are removed, then the user record
     itself.
   - The tombstone is written with the user id and the deletion time.
5. The answer is 202 with `{ "success": true }`.

Other parts of the server use the tombstone in three ways:

- The sign-in guard refuses every application route for a deleted account with 403.
- Public lookups, such as a profile code or a shared garden, answer 404 for a deleted account, as if it never existed.
- Every transaction that changes account data first calls the "mutation fence". The fence checks the tombstone and
  moves the user record's `updatedAt` forward inside the same transaction. A deletion running at the same time then
  sees a changed account and stops with 409, so the two cannot overlap.

## Why it was done this way

- **One transaction.** A half-deleted account, for example a removed profile with a garden still in place, would be
  hard to repair. Running every step in one transaction means the deletion either happens fully or not at all.
- **A recent sign-in.** A session stays valid for 24 hours, so a computer left signed in or a stolen session cookie
  would be enough to delete the account for good. Asking for a sign-in from the last 5 minutes uses the same limit
  (`freshAge`) that Better Auth applies to its own sensitive actions, read from the same constant.
- **Read twice.** The first read happens outside the transaction because the avatar queue is outside the database
  transaction. The second read inside it, compared on `updatedAt`, makes sure nothing changed in between.
- **Tombstone instead of nothing.** Without a record of the deletion, a request that started before the deletion could
  recreate a profile or a garden for an account that no longer exists. The tombstone, together with the fence, closes
  that gap.
- **Each repository removes its own records.** The ownership, signature, garden picture, generated garden and profile
  repositories each have their own delete method. The account deletion service only decides the order. This keeps the
  knowledge of each collection in one place.
- **Gift records stay.** A gift involves two people. Deleting one of them removes only that person's id from the
  record, so the other person's history and the payment trail stay intact.

## Connections

- The garden records are described in the ownership and verification chapters.
- Sharing requests and grants come from the garden sharing chapter.
- Payments and gifts come from the payments chapter.
- Avatar pictures and their cleanup queue come from the avatars chapter.
- The sign-in records belong to Better Auth, the sign-in library described in the authentication chapter.

## Limits

- The account deletion repository still reads the ownership and signature collections and the sign-in collections by
  name to find what to delete.
- After signing in again, the user lands on the main page and has to open the deletion page again.
- A deletion that runs at the same time as another change to the account stops with 409, and the user has to retry.
