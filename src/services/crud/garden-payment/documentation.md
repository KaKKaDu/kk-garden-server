---
title: Garden payments and gifts
repository: server
chapter: implementation
order: 270
files:
  - src/routes/payments/
  - src/services/crud/garden-payment/
  - src/services/transactions/garden-payment/
  - src/utils/to-conflict-error.ts
related:
  - shared/src/schemas/routes/payments/documentation.md
  - server/src/lib/auth/documentation.md
---

# Garden payments and gifts

## What was done

A user needs a paid payment before a garden can be assigned to them. This module creates and confirms these
payments. A person can pay for themselves or give a garden to someone else as a gift.

## How it works

**Paying for yourself**

1. A signed-in user with a confirmed email address starts a payment.
2. The server refuses if this person already has a paid payment. If a payment is already waiting, it returns that
   one instead of creating a second.
3. The payment is confirmed. Later, when the garden is assigned, the payment is linked to it and is used up.

**Giving a gift**

1. The payer enters the recipient's email address. The recipient does not need an account, but must not have a
   garden or a paid payment.
2. When the payment is confirmed, the recipient gets an invitation email in the colour of the payer's profile.
3. If the recipient has no account yet, the gift is linked to them when they create one with this email address.
   A gift whose garden was deleted together with the recipient's account is never linked again.
4. The payer can see all their gifts and send a failed invitation again.

**Test payments.** No real payment provider is connected. The setting `MOCK_PAYMENTS_ENABLED=true` allows the payer
to confirm a payment without money. It is allowed in production too, because the deployed diploma version has no real
payments, and the server writes a warning to the log when it starts that way.

## Why it was done this way

A payment can be started twice, for example by a double click or in two browser windows. It must still never give
one person two gardens, or charge them twice for one.

| Decision                                                  | Reason                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------- |
| Payments are checked again inside a transaction           | The account or the recipient may have changed since the request started.  |
| The database also allows only one paid payment per person | The rule holds even if two requests arrive at the same moment.            |
| A failed email does not cancel a gift                     | The payment is already valid, and the invitation can be sent again.       |
| The payment provider is a separate part of the code       | A real provider can be connected without changing the rules for payments. |
| Test payments must be turned on by name                   | Nobody gets a garden for free because a setting was forgotten.            |

## Connections

- **Uses:** the users, the profiles, the garden ownerships, the deleted accounts, the database access and Resend for
  emails.
- **Used by:** the assignment of gardens, the authentication and the account deletion.

## Limits

- Only test payments are possible, so money cannot be paid or returned yet.
- The same person cannot have two paid payments at once.
- A used gift is never given back. When its recipient deletes their account, the gift becomes `garden_deleted`, is
  unlinked from the account and is skipped when a new account with the same email address is linked. That email
  can get a new garden only through a new payment. An unused gift is only unlinked, so it stays available for that
  email. Gifts of accounts deleted before this rule existed are corrected once by hand in the database.
