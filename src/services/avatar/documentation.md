---
title: Avatars
repository: server
chapter: implementation
order: 260
files:
  - src/routes/profile/avatar/
  - src/services/avatar/
  - src/utils/consume-rate-limit.ts
related:
  - shared/src/schemas/routes/profile/documentation.md
  - server/src/services/crud/profile/documentation.md
---

# Avatars

## What was done

A user can add a picture to their profile. The pictures are stored in Cloudflare R2, a file storage service, and
not in the database. This module lets the browser send a picture safely, turns it into one standard form and
deletes files that are no longer needed.

## How it works

**Adding a picture**

1. The browser tells the server the type and size of the picture. The server saves an upload session and answers
   with a link that is valid for 15 minutes.
2. The browser sends the picture straight to the file storage, into a temporary folder.
3. The browser asks the server to finish. The server claims the session, so that two requests cannot process the
   same picture.
4. The server reads the file and checks its size, its real type and its dimensions. It accepts still JPEG, PNG
   and WebP pictures.
5. The picture is made smaller (at most 512 × 512 pixels), saved as WebP and stored under a new name.
6. In one transaction, the session is marked as completed and the profile starts to use the new picture.

**Deleting files**

Every file is put on a deletion list before it is needed for the last time. A job then checks each file. If a
profile or an unfinished upload still uses it, the job looks again later. Otherwise, it deletes the file. The job
reads the upload before the profile. In the other order, a picture that is being saved at that moment could look
unused in both places.

## Why it was done this way

A file from a user is a risk: it can be very large, damaged or not a picture at all. The server never shows the
original file to anyone, only the version it created itself.

| Decision                                           | Reason                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| The browser sends the file straight to the storage | Large files do not slow down the server.                                   |
| The server checks the content, not only the name   | A file that only pretends to be a picture is refused.                      |
| The picture is created again as WebP               | It is small, and hidden details such as the place of a photo are not kept. |
| Links to pictures expire after 12 hours            | A link that was passed on does not work forever.                           |
| A user can start 5 uploads per hour, one at a time | Nobody can fill the storage.                                               |
| Files are put on the deletion list early           | If the server stops halfway, no forgotten file stays in the storage.       |
| A failed upload can be tried three times           | A short problem with the storage does not force the user to start again.   |

## Connections

- **Uses:** Cloudflare R2, the sharp library for pictures, the Agenda library for the jobs, the profiles, the
  users, the configuration and the database access.
- **Used by:** the profile, the profile cards, shared gardens and the account deletion.

## Limits

- Each server processes two pictures at the same time. More requests are asked to try again later.
- Moving pictures are not supported.
- An entry on the deletion list is kept for 72 hours. If the storage does not work for that long, the file stays.
