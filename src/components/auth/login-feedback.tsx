/** Error or status line under a login step. */
export function LoginFeedback({
  errorText,
  notice,
}: {
  errorText: string | null;
  notice: string | null;
}) {
  if (errorText) {
    return (
      <p id="login-error" role="alert" className="text-center text-sm text-destructive">
        {errorText}
      </p>
    );
  }
  if (notice) {
    return (
      <p role="status" className="text-center text-sm text-muted-foreground">
        {notice}
      </p>
    );
  }
  return null;
}
