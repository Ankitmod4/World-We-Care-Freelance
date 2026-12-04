/**
 * What a person may be told when something throws.
 *
 * Our own code refuses things with a plain `Error` and a sentence meant
 * to be read ("Post can't be empty."). Everything else that can be
 * thrown — a Prisma error, a TypeError, a failed file write — describes
 * our insides: table names, file paths, source lines. Routes used to
 * return `err.message` for all of them alike.
 *
 * So the message goes out only when it was written to. The rest is
 * logged, and the caller's own sentence goes out instead.
 */

const GENERIC = "Something went wrong. Please try again.";

/** Built-in errors mean a bug or a bad value, never a message for a person. */
const INTERNAL = [TypeError, RangeError, SyntaxError, ReferenceError, URIError, EvalError];

export function publicError(err: unknown, fallback = GENERIC): string {
  if (!(err instanceof Error)) return fallback;

  // Checked by name: a Prisma error comes from a generated client, and
  // one bundled twice is not `instanceof` itself.
  const prisma = /^PrismaClient/.test(err.name) || /^PrismaClient/.test(err.constructor.name);
  if (prisma) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") return "That already exists.";
    if (code === "P2025") return "That's no longer there.";
  }

  // A system error (ENOENT, ECONNREFUSED…) is a plain Error with a code.
  const system = typeof (err as { errno?: unknown }).errno === "number" || "syscall" in err;

  if (prisma || system || INTERNAL.some((k) => err instanceof k)) {
    console.error("[api]", err);
    return fallback;
  }
  return err.message || fallback;
}
