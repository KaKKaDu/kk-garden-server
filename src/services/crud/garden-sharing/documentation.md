---
title: Garden sharing and viewing
repository: server
chapter: implementation
order: 340
files:
  - src/routes/garden/
  - src/routes/sharing/
  - src/services/crud/garden-sharing/
  - src/services/transactions/garden-sharing/
related:
  - server/src/services/crud/profile/documentation.md
  - server/src/services/crud/ownership/documentation.md
---

# Garden sharing and viewing

## What was done

A garden is private by default: only its owner sees it. This module lets the owner decide who else may see it. Another
user asks for access, and the owner accepts or declines. The owner can take access back at any time.

## How it works

1. A user enters another person's profile code. The server shows that person's card and the current relationship: who
   can already see whose garden, and whether a request is waiting.
2. The user sends a request. There can be only one waiting request for each pair of people.
3. The owner sees incoming requests and accepts or declines them. The person who asked can cancel the request.
4. Accepting creates an access grant and removes the request in the same transaction.
5. With a grant, the viewer can open the owner's garden together with the owner's name and picture.
6. The owner can revoke the grant. Both sides see lists of their requests and grants, newest first, page by page.

Every change checks that the accounts involved are active and not being deleted. Changes run in transactions.

## Why it was done this way

| Decision                                                                  | Reason                                                                                      |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Access is asked for, not given away                                       | Nobody can push their garden on another person, and the owner always decides.               |
| People are found by profile code                                          | Email addresses stay private, and finding people by code is limited to 30 tries per minute. |
| Access goes in one direction                                              | Seeing someone's garden doesn't show them yours. Two people who want both need two grants.  |
| A missing garden and a closed account look the same                       | A viewer can't find out whether the owner deleted or lost their account.                    |
| One waiting request and one grant for each pair, enforced by the database | Two requests at the same time can't create duplicates.                                      |

## Connections

- **Uses:** the profiles and profile codes, the ownership, the signatures, the visualisations, the users and the account
  deletion.
- **Used by:** the account deletion, which removes all requests and grants of the account, and the client's approvals
  and shared garden pages.

## Limits

- A grant has no end date. It lasts until the owner revokes it or one of the accounts is deleted.
- A viewer sees the whole garden. There is no partial or time-limited view.
