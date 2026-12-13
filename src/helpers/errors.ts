export class SessionExpiredError extends Error {
  constructor() {
    super("SESSION_EXPIRED");
  }
}

export const errMsg = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

export const isAuthError = (e: unknown): boolean =>
  e instanceof SessionExpiredError ||
  /AUTH_KEY_UNREGISTERED|AUTH_KEY_DUPLICATED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED/.test(
    errMsg(e)
  );
