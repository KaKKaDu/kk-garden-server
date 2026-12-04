import type { z } from "zod";
import type { avatarStorageEnvSchema } from "@/../env-vars/env.schema.ts";

export type AvatarStorageConfig = z.infer<typeof avatarStorageEnvSchema>;

export type AvatarStorageSignedUrl = {
  url: string;
  expiresAt: string;
};

export type AvatarStorageUpload = AvatarStorageSignedUrl & {
  objectKey: string;
};

export type AvatarStorageObject = {
  objectKey: string;
};
