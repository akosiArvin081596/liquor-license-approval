// Every message an import can record or print. Messages hold counts, HTTP
// statuses, offsets and field names only, never a row value, a response body
// or the app token (T2 plan § 4).

export class ImportError extends Error {
  name = "ImportError";
}

const MAX_LENGTH = 300;

/** The only text that may go into ImportRun.error or the logs. */
export function safeErrorMessage(err: unknown): string {
  let message: string;
  if (err instanceof ImportError) {
    message = err.message;
  } else if (isPrismaKnownError(err)) {
    // Prisma messages can quote the values that failed; keep only the code.
    message = `database error ${err.code}`;
  } else if (err instanceof Error) {
    message = `unexpected ${err.name}`;
  } else {
    message = "unexpected error";
  }
  return message.slice(0, MAX_LENGTH);
}

function isPrismaKnownError(err: unknown): err is { code: string } {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof err.code === "string" &&
    /^P\d{4}$/.test(err.code)
  );
}
