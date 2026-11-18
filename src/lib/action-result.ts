/** Return type of every server action (CLAUDE.md conventions). */
export type ActionResult<TData, TError extends string = string> =
  | { ok: true; data: TData }
  | { ok: false; error: TError };
