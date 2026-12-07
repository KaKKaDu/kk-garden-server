---
title: Authentication and users
repository: server
chapter: implementation
order: 240
files:
  - src/lib/auth/
  - src/routes/auth/
  - src/services/crud/user/
  - src/utils/escape-html.ts
  - src/utils/to-mongo-user-id.ts
related:
  - shared/src/schemas/routes/verify/documentation.md
  - server/src/lib/routes/documentation.md
  - server/src/services/mongo/documentation.md
---

# Authentication and users

## What was done

A garden belongs to a person, so the server must know who sends each request. This module signs people in,
sends the sign-in codes by email and gives the other services the data of a user. It is built on
Better Auth, an open-source authentication library.

## How it works

All requests under `/api/auth` are passed to Better Auth, which stores its data in the same database and
through the same connection as the rest of the server.

| Way to sign in   | How it works                                                             |
| ---------------- | ------------------------------------------------------------------------ |
| Google or GitHub | The person confirms who they are there. This also creates a new account. |
| Email code       | A six-digit code is sent to the address of an existing account.          |
| Passkey          | The device confirms the person, for example with a fingerprint.          |

After the sign-in, the browser keeps a session cookie that is valid for 24 hours. When `AUTH_COOKIE_DOMAIN`
is set, for example to `example.com`, the cookie belongs to that domain and all its subdomains. The client on
`example.com` and the API on `api.example.com` then share the session, and the Next.js server can pass the
cookie on when it asks the API for the name shown in the page title. The server adds these rules to what the
library does:

1. **Deleted accounts.** A deleted account cannot get a new session. Users can be deleted only through the
   application's own account deletion, because it also removes the garden and the profile.
2. **Sensitive actions.** Changing or deleting a passkey and changing the email address need a sign-in from
   the last five minutes.
3. **Paid gardens.** When a user with a confirmed email address is created or changed, the payments that
   were made for this address are linked to the account.
4. **Email codes.** Before a code is stored, the time of the last change in the user's record is updated. If
   the record changed in the meantime, for example because the account is being deleted, no code is stored.
5. **Failed emails.** Better Auth ignores errors when an email is sent. The server remembers them and
   answers with an error, so that the person does not wait for a code that will not come.

The other services read users through `UserService`. It turns the record of Better Auth into the shared `User`
type and works out the status of the account.

## Why it was done this way

Authentication is easy to get wrong, and a mistake would give a stranger access to someone's garden. The
general part is therefore left to a tested library, and only the rules of this application are written here.

| Decision                                                   | Reason                                                                      |
| ---------------------------------------------------------- | --------------------------------------------------------------------------- |
| No passwords                                               | There are no passwords that could be stolen, reused or forgotten.           |
| Codes are stored hashed and last five minutes              | The database does not show the codes, and a stolen code soon stops working. |
| Three attempts per code and a limit on requests            | Codes cannot be guessed by trying many of them.                             |
| The same answer for known and unknown addresses            | Nobody can find out who has an account by requesting codes.                 |
| The email uses the colour of the person's profile          | The message looks like a part of the application.                           |
| Errors from the email service are not logged whole         | They could contain the code or the key of the email service.                |
| Cookies are not readable by scripts                        | Malicious code on a page cannot copy the session.                           |
| Client and API share one domain instead of `SameSite=None` | Browsers that block third-party cookies still keep the session.             |

## Connections

- **Uses:** Better Auth, Resend for emails, the configuration, the database access, the profile colours, the
  garden payments and the list of deleted accounts.
- **Used by:** the check that protects the routes, and all services that need the data of a user.

## Limits

- A new account needs Google or GitHub. An email code works only for an existing account.
- The statuses `inactive` and `deleted` are supported, but no part of the server sets them. A deleted account
  is removed from the database.
- If the email service does not work, people can still sign in with the other ways. The error is shown only for
  existing accounts, because nothing is sent to unknown addresses.
