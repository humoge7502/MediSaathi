/** Client-safe cookie name shared by the session reader and the proxy's
 *  cookie-authenticated mutation check. Kept out of `session.ts` so the proxy
 *  does not pull Prisma into its bundle just to know the name. */
export const SESSION_COOKIE = "medisaathi_session";
