import type { emailOTP } from "better-auth/plugins";

export type SendVerificationOTP = Parameters<
  typeof emailOTP
>[0]["sendVerificationOTP"];
export type AuthOtpPayload = Parameters<SendVerificationOTP>[0];
export type AuthOtpContext = NonNullable<Parameters<SendVerificationOTP>[1]>;
