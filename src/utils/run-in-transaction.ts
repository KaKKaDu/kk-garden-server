import { AppError, type DataObject } from "@kk-garden/shared/errors";
import type { ClientSession, Mongoose } from "mongoose";

export const runInTransaction = async <T extends DataObject>(
  db: Mongoose,
  incompleteMessage: string,
  operation: (session: ClientSession) => Promise<T>,
): Promise<T> => {
  const session: ClientSession = await db.startSession();
  try {
    const result: T = await session.withTransaction(
      (): Promise<T> => operation(session),
    );
    if (!result) {
      throw new AppError({ status: 503, message: incompleteMessage });
    }
    return result;
  } finally {
    await session.endSession();
  }
};
