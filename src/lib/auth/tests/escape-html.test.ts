import { describe, expect, it } from "@jest/globals";
import { escapeHtml } from "@/utils/escape-html.ts";

describe("escapeHtml", () => {
  it("leaves plain text as it is", () => {
    expect(escapeHtml("123456")).toBe("123456");
  });

  it("escapes angle brackets", () => {
    expect(escapeHtml("<script>")).toBe("&lt;script&gt;");
  });

  it("escapes the ampersand", () => {
    expect(escapeHtml("a & b")).toBe("a &amp; b");
  });

  it("escapes double and single quotes", () => {
    const quote = String.fromCharCode(34);

    expect(escapeHtml(`${quote}it's${quote}`)).toBe("&quot;it&#39;s&quot;");
  });

  it("escapes the ampersand of an existing entity again", () => {
    expect(escapeHtml("&amp;")).toBe("&amp;amp;");
  });

  it("returns an empty string for an empty string", () => {
    expect(escapeHtml("")).toBe("");
  });
});
