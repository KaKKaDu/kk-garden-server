---
title: Generated gardens and selection
repository: server
chapter: implementation
order: 310
files:
  - src/routes/assign/assign-cancel.route.ts
  - src/routes/generate/
  - src/services/crud/visualisation/
  - src/services/crud/visualisation-pending/
  - src/services/transactions/pending-visualisation-creation/
related:
  - server/src/lib/generations/documentation.md
  - server/src/lib/generations/reports/documentation.md
---

# Generated gardens and selection

## What was done

Before a user gets a garden, they see several and choose the one they like. This module keeps the generated gardens while
the user decides, and saves only the chosen one.

## How it works

1. The client asks for gardens. One request can return 1 to 10 of them, and 3 by default. Each user can send at most
   10 such requests a minute; the next one gets 429.
2. The server generates them and saves them as pending, in one transaction. Together they form a group with a common
   ID. If the user asks for more, the new gardens join the same group.
3. Each garden's ID is the hash of its content, so the same garden can't appear twice in a group.
4. When the user chooses a garden, the server finds it in the group and checks that its hash is still correct. Then it
   saves it as a final visualisation and deletes the whole group.
5. If the user cancels, the group is deleted.

Pending gardens that nobody chooses are deleted automatically after 72 hours.

## Why it was done this way

| Decision                                        | Reason                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The choice is kept on the server                | The client sends only the ID of the chosen garden, so it can't send a garden it made up.            |
| Pending and final gardens are stored separately | Most generated gardens are never chosen, and they shouldn't mix with the ones people own.           |
| The database deletes old pending gardens itself | If the user closes the page, nothing has to be cleaned up by hand.                                  |
| A group belongs to one user                     | Nobody can choose or cancel someone else's gardens, even if they know the ID of the group.          |
| The hash is checked again before saving         | A garden that was changed in the database can't become someone's garden.                            |
| 10 generation requests a minute per user        | Each garden costs about 5 ms and 82 KB for 72 hours, so a script could otherwise fill the database. |

## Connections

- **Uses:** the garden generator, the garden reports, the database access and the account deletion.
- **Used by:** the assignment of gardens, which is the next step after choosing.

## Limits

- The limit counts requests, not gardens, so one user can still create up to 100 pending gardens a minute.
