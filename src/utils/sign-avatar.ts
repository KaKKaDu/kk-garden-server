import type { Nullable } from "@kk-garden/shared/types";
import type { AvatarStorageService } from "@/services/avatar/avatar-storage/avatar-storage.service.ts";
import type { AvatarStorageSignedUrl } from "@/services/avatar/avatar-storage/types.ts";
import { requireData } from "@/utils/require-data.ts";

export const signAvatar = async (
  avatarStorage: AvatarStorageService,
  objectKey: Nullable<string>,
): Promise<AvatarStorageSignedUrl | null> =>
  objectKey
    ? requireData(
        await avatarStorage.signRead(objectKey),
        "Avatar delivery could not be signed",
      )
    : null;
