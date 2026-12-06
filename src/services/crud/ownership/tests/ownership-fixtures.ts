export const ownership = {
  _id: "ownership-1",
  userId: "user-1",
  signatureId: "signature-1",
  ownershipProof: "proof",
  assignedAt: "2026-12-06T10:00:00.000Z",
};

export const ok = (data?: unknown) => ({ success: true, data });
export const fail = (error: Error = new Error("failed")) => ({
  success: false,
  errors: [error],
});
