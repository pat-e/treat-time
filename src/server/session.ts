import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { Store } from './db.js';
import type { Session } from './saveSchema.js';

export const DEVICE_COOKIE = 'treat_time_device';
export const DEVICE_HEADER = 'X-Device-Token';
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Tokens sent by this device, the cookie first. The header is the localStorage copy, which still
 * works when the cookie was cleared; either of them may be the one that is linked.
 */
function deviceTokens(req: Request): string[] {
  const cookie = req
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${DEVICE_COOKIE}=`))
    ?.slice(DEVICE_COOKIE.length + 1);
  const tokens = [cookie, req.get(DEVICE_HEADER)].filter((t): t is string => UUID.test(t ?? ''));
  return [...new Set(tokens.map((t) => t.toLowerCase()))];
}

const cookieOptions = (req: Request) =>
  ({
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || req.get('x-forwarded-proto') === 'https',
    path: '/',
  }) as const;

/** Every answer renews the cookie, so a device that is used at least once a year stays linked. */
function linked(store: Store, req: Request, res: Response, token: string, id: string): Session {
  res.cookie(DEVICE_COOKIE, token, { ...cookieOptions(req), maxAge: ONE_YEAR_MS });
  return { profile: store.getProfile(id)!, save: store.getSave(id)!, deviceToken: token };
}

export function currentSession(store: Store, req: Request, res: Response): Session {
  for (const token of deviceTokens(req)) {
    const id = store.touchDevice(token);
    if (id) return linked(store, req, res, token, id);
  }
  return { profile: null, profiles: store.listProfiles() };
}

export function selectProfile(
  store: Store,
  req: Request,
  res: Response,
  profileId: string,
  label: string,
): Session {
  const [token = randomUUID(), ...others] = deviceTokens(req);
  others.forEach((other) => store.unlinkDevice(other));
  store.linkDevice(token, profileId, label);
  return linked(store, req, res, token, profileId);
}

export function unlinkSession(store: Store, req: Request, res: Response): Session {
  deviceTokens(req).forEach((token) => store.unlinkDevice(token));
  res.clearCookie(DEVICE_COOKIE, cookieOptions(req));
  return { profile: null, profiles: store.listProfiles() };
}
