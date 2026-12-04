---
title: Profiles and profile codes
repository: server
chapter: implementation
order: 250
files:
  - src/routes/profile/lookup/
  - src/routes/profile/profile-root.get.route.ts
  - src/routes/profile/profile-root.patch.route.ts
  - src/routes/profile/profile.routes.ts
  - src/services/crud/profile/
  - src/services/crud/profile-lookup/
  - src/utils/run-in-transaction.ts
  - src/utils/sign-avatar.ts
related:
  - shared/src/schemas/routes/profile/documentation.md
  - server/src/lib/auth/documentation.md
---

# Profiles and profile codes

## What was done

Every user can have a profile with a name, a short text, a colour and a picture. The profile is the public
side of an account: it is what other people see next to a shared garden. This module also gives each profile a
code, so that people can find each other without using email addresses.

## How it works

**Reading and changing a profile**

1. A user reads and changes only their own profile. The server takes the user from the session, not from the
   request.
2. The first change must contain a name, because it creates the profile. Later, single fields can be changed
   or removed.
3. Changes run in a transaction that first checks that the account is active and is not being deleted.
4. The picture is stored outside the database. The profile holds only its key, and the server creates a
   temporary link to the picture each time the profile is read.

**Finding a person**

1. When the owner opens a profile that has no code yet, the server creates one. It has 16 random
   letters and digits.
2. Another user who knows the code can ask for the person's card. It contains only the name and the picture.
3. Each user can make 30 requests per minute.

## Why it was done this way

Sharing a garden needs a way to name the other person. An email address is private, and a list of all users
would show everyone to everyone. With a code, people decide themselves who can find them.

| Decision                                              | Reason                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| The code is random and long                           | Nobody can find people by trying codes.                             |
| Letters and digits that look alike are left out       | The code can be read aloud or copied by hand.                       |
| The same answer for a wrong code and a closed account | Nobody can find out whether an account was deleted or suspended.    |
| The card contains only the name and the picture       | It is enough to recognise a person and does not show anything else. |
| A removed picture is first put on the deletion list   | If the server stops halfway, the file is still deleted later.       |

## Connections

- **Uses:** the users, the database access, the avatar storage and cleanup, the account deletion and the shared
  colour palette.
- **Used by:** garden sharing, garden payments, the sign-in emails and the account deletion.

## Limits

- A user cannot change the code.
- The code is created only after the profile has a name, so people without a profile cannot be found.
