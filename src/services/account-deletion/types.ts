import type {
  Nullable,
  Profile,
  ProfileAvatarUploadSession,
} from "@kk-garden/shared/types";
import type { ObjectId } from "mongodb";
import type { OwnershipRepository } from "@/services/crud/ownership/ownership.repository.ts";
import type { ProfileRepository } from "@/services/crud/profile/profile.repository.ts";
import type { SignatureRepository } from "@/services/crud/signature/signature.repository.ts";
import type { VisualisationRepository } from "@/services/crud/visualisation/visualisation.repository.ts";
import type { VisualisationPendingRepository } from "@/services/crud/visualisation-pending/visualisation-pending.repository.ts";

export type AccountDeletionUserDocument = {
  _id: ObjectId | string;
  email: string;
  updatedAt?: Date;
};

export type AccountDeletionSnapshot = {
  user: Nullable<AccountDeletionUserDocument>;
  profile: Nullable<Profile>;
  uploads: ProfileAvatarUploadSession[];
};

export type AccountDeletionUserLookup = {
  user: Nullable<AccountDeletionUserDocument>;
};

export type AccountDeletionCascadeRecords = {
  signatureIds: string[];
  visualisationIds: string[];
};

export type AccountDeletionUserDeleteResult = {
  deletedCount: number;
};

export type AccountDeletionRecordRepositories = {
  ownerships: OwnershipRepository;
  signatures: SignatureRepository;
  visualisations: VisualisationRepository;
  pendingVisualisations: VisualisationPendingRepository;
  profiles: ProfileRepository;
};
