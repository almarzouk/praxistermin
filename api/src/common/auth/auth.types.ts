export type Role = 'admin' | 'mfa' | 'arzt';

/** What the access token carries; attached to request.user by the AuthGuard. */
export interface AuthUser {
  sub: string; // user id
  pid: string; // active practice id
  role: Role;
  demo: boolean;
  prid?: string | null; // practitioner id when role = arzt
}

export const ACCESS_COOKIE = 'pt_access';
export const REFRESH_COOKIE = 'pt_refresh';
