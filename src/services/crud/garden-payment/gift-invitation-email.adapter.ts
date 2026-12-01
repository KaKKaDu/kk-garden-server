import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import { createProfilePalette } from "@kk-garden/shared/constants";
import { Resend } from "resend";
import { Logger } from "@lib/logs/logger.ts";

type GiftInvitationEmailContent = {
  subject: string;
  text: string;
  html: string;
};

export class GiftInvitationEmailAdapter {
  constructor(
    private readonly resend: Resend,
    private readonly sender: string,
    private readonly signInUrl: string,
  ) {}

  async sendInvitation(
    recipientEmail: string,
    payerEmail: string,
    accentHex: string,
  ): Promise<SuccessDataAny<{ sent: true }>> {
    let result: SuccessDataAny<{ sent: true }>;
    try {
      const { error } = await this.resend.emails.send({
        from: this.sender,
        to: recipientEmail,
        ...this.createContent(payerEmail, accentHex),
      });
      if (error) {
        throw new AppError({
          status: 502,
          message: "Gift invitation email was rejected",
          context: { provider: "resend", statusCode: error.statusCode },
        });
      }
      result = { success: true, data: { sent: true } };
    } catch (error: unknown) {
      result = {
        success: false,
        errors: [
          error instanceof AppError
            ? error
            : new AppError({
                status: 502,
                message: "Gift invitation email could not be delivered",
                context: { provider: "resend" },
              }),
        ],
      };
    }
    Logger.report("GiftInvitationEmailAdapter.sendInvitation", result);
    return result;
  }

  private createContent(
    payerEmail: string,
    accentHex: string,
  ): GiftInvitationEmailContent {
    const palette = createProfilePalette(accentHex);
    const escapedUrl: string = this.escapeHtml(this.signInUrl);
    const escapedPayerEmail: string = this.escapeHtml(payerEmail);
    const subject: string = "A garden gift is waiting for you";
    const text: string = [
      "Someone has gifted you a kk-garden payment.",
      `This gift was sent by ${payerEmail}.`,
      "Sign in or create an account using this email address, then assign your garden.",
      "",
      `Continue at: ${this.signInUrl}`,
    ].join("\n");
    const html: string = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${this.escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f6f4;color:${palette.onSurface};font-family:Arial,Helvetica,sans-serif;">
    <div style="padding:24px 12px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;margin:0 auto;background-color:${palette.surface};">
        <tr>
          <td style="padding:32px 28px 28px;">
            <p style="margin:0 0 24px;color:${palette.accentText};font-size:15px;font-weight:700;letter-spacing:0.04em;">kk-garden</p>
            <h1 style="margin:0 0 12px;color:${palette.onSurface};font-size:24px;line-height:1.3;font-weight:700;">${this.escapeHtml(subject)}</h1>
            <p style="margin:0 0 12px;color:${palette.onSurface};font-size:16px;line-height:1.5;">Someone has gifted you a kk-garden payment.</p>
            <p style="margin:0 0 12px;color:${palette.onSurface};font-size:16px;line-height:1.5;">This gift was sent by ${escapedPayerEmail}.</p>
            <p style="margin:0 0 24px;color:${palette.onSurface};font-size:16px;line-height:1.5;">Sign in or create an account using this email address, then assign your garden.</p>
            <a href="${escapedUrl}" style="display:inline-block;padding:14px 20px;border-radius:8px;background-color:${palette.accent};color:${palette.onAccent};font-size:16px;font-weight:700;text-decoration:none;">Continue to kk-garden</a>
          </td>
        </tr>
      </table>
    </div>
  </body>
</html>`;
    return { subject, text, html };
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character: string): string => {
      switch (character) {
        case "&":
          return "&amp;";
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case String.fromCharCode(34):
          return "&quot;";
        default:
          return "&#39;";
      }
    });
  }
}
