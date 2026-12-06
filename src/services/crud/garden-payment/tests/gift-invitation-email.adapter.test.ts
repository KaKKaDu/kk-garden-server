import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Resend } from "resend";
import { GiftInvitationEmailAdapter } from "../gift-invitation-email.adapter.ts";

type Email = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
};
const send = jest.fn<(email: Email) => Promise<{ error: unknown }>>();
const adapter = new GiftInvitationEmailAdapter(
  { emails: { send } } as unknown as Resend,
  "garden@example.com",
  "https://garden.example.com/sign-in?a=1&b=2",
);
const sent = (): Email => send.mock.calls[0][0];

describe("GiftInvitationEmailAdapter", () => {
  beforeEach(() => {
    send.mockReset();
    send.mockResolvedValue({ error: null });
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("sends the invitation from the sender to the recipient", async () => {
    const result = await adapter.sendInvitation(
      "rose@example.com",
      "payer@example.com",
      "#336633",
    );

    expect(result).toEqual({ success: true, data: { sent: true } });
    expect(sent()).toMatchObject({
      from: "garden@example.com",
      to: "rose@example.com",
      subject: "A garden gift is waiting for you",
    });
  });

  it("names the payer and the sign-in link in the text", async () => {
    await adapter.sendInvitation(
      "rose@example.com",
      "payer@example.com",
      "#336633",
    );

    expect(sent().text).toContain("This gift was sent by payer@example.com.");
    expect(sent().text).toContain(
      "Continue at: https://garden.example.com/sign-in?a=1&b=2",
    );
  });

  it("escapes the payer email and the link in the HTML", async () => {
    await adapter.sendInvitation(
      "rose@example.com",
      "<b>payer</b>@example.com",
      "#336633",
    );

    expect(sent().html).toContain("&lt;b&gt;payer&lt;/b&gt;@example.com");
    expect(sent().html).not.toContain("<b>payer</b>");
    expect(sent().html).toContain(
      "https://garden.example.com/sign-in?a=1&amp;b=2",
    );
  });

  it("returns a 502 when the provider rejects the email", async () => {
    send.mockResolvedValue({ error: { statusCode: 422 } });

    const result = await adapter.sendInvitation(
      "rose@example.com",
      "payer@example.com",
      "#336633",
    );

    expect(result.success).toBe(false);
    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 502,
      message: "Gift invitation email was rejected",
    });
  });

  it("returns a 502 without throwing when the provider call fails", async () => {
    send.mockRejectedValue(new Error("network down"));

    const result = await adapter.sendInvitation(
      "rose@example.com",
      "payer@example.com",
      "#336633",
    );

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 502,
      message: "Gift invitation email could not be delivered",
    });
  });

  it("colours the email with a palette made from the accent", async () => {
    await adapter.sendInvitation(
      "rose@example.com",
      "payer@example.com",
      "#336633",
    );
    const plain = send.mock.calls[0][0].html;
    send.mockClear();

    await adapter.sendInvitation(
      "rose@example.com",
      "payer@example.com",
      "#cc3366",
    );

    expect(sent().html).not.toBe(plain);
  });
});
