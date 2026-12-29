import type { NextFunction, Request, Response } from 'express';
import { DEVICE_HEADER } from './session.js';

/** Origins of the web view inside the mobile apps (Capacitor on iOS and Android). */
const APP_ORIGINS = new Set([
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
]);

export const isAppOrigin = (req: Request): boolean => APP_ORIGINS.has(req.get('origin') ?? '');

/**
 * Lets the mobile apps talk to this server from their own origin. Every other origin is handled as
 * if this did not exist. Credentials stay disallowed: the apps identify themselves with the device
 * header, so neither cookies nor admin passwords ever travel with their requests.
 */
export function appCors(req: Request, res: Response, next: NextFunction): void {
  if (!isAppOrigin(req)) return next();
  res.vary('Origin');
  res.setHeader('Access-Control-Allow-Origin', req.get('origin')!);
  if (req.method !== 'OPTIONS') return next();
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', `Content-Type, ${DEVICE_HEADER}`);
  res.setHeader('Access-Control-Max-Age', '600');
  res.status(204).end();
}
