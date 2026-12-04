export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => {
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
