---
title: App startup and HTTP base
repository: server
chapter: implementation
order: 210
files:
  - src/init.ts
  - src/server.ts
  - src/lib/logs/logger.ts
  - src/lib/route-error/route-error.ts
  - src/lib/routes/
  - src/lib/variables/variables.ts
  - src/types/auth-request.types.ts
  - src/types/route.types.ts
  - src/utils/capture-success-data.ts
  - src/utils/require-data.ts
related:
  - shared/src/errors/documentation.md
---

# App startup and HTTP base

## What was done

This module starts the server and gives every other part of it the same base: how a route is
registered, who may call it, how errors are returned and how results are logged.

The server uses Fastify, a framework for Node.js that receives HTTP requests.

## How it works

The server starts in this order, and stops at the first step that fails:

1. The records of deleted accounts and the pending gardens get their database indexes.
2. The list of allowed client addresses is read from the configuration.
3. The security checks and nine groups of routes are registered.
4. The avatar cleanup starts, and then the server accepts requests.

When the server is told to stop, it also stops the avatar cleanup before it exits.

The server listens on port 8090 unless `PORT` sets another one, because hosting platforms often choose the
port themselves. With `TRUST_PROXY=true`, Fastify takes the address of the user from the headers of the proxy
in front of the server. Without it, every request behind a proxy would seem to come from the proxy, and all
users would share one limit of sign-in attempts.

A request passes these checks:

| Check          | What it does                                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Allowed origin | Requests that change data are refused unless they come from an allowed client address.                                       |
| Authentication | In groups that need a signed-in user, `authGuard` finds the session and refuses users who are not signed in or were deleted. |
| Data           | Zod schemas from the shared package check the request and the response.                                                      |

Operations return a result that is either a success with data or a list of errors.
`captureSuccessData` turns a thrown error into such a result and logs it, and `requireData` takes the
data out or throws the error again. `HandleRouteError` turns errors into the answer that the client
receives. `sendUserResult` does these steps for routes that answer a signed-in user with the result of one
operation.

## Why it was done this way

The garden is private, so each request has to be checked before any other code sees it. The checks are
written once, so a group of routes is protected by adding one line to it.

| Decision                                                  | Reason                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| The server stops when a startup step fails                | A server that is only partly ready could lose data or let in a deleted user.    |
| The origin is checked for every request that changes data | Another website cannot use the cookies of a signed-in user to act for them.     |
| Operations return errors instead of throwing them         | The calling code has to decide what to do with a failure, and cannot forget it. |
| Errors are turned into responses in one class             | The client always gets the same format, and can show a useful message.          |
| Routes are small functions registered in groups           | If one route cannot be registered, the server names it in the error.            |

## Connections

- **Uses:** the shared error types, the authentication service, the avatar cleanup and the account
  deletion records.
- **Used by:** all routes and services of the server.

## Limits

- `TRUST_PROXY=true` is safe only when the server cannot be reached past the proxy, because otherwise a
  caller could send a false address in the header.
- Log messages go to the console only, and are not stored by the server.
