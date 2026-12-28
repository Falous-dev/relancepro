import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthPayload {
  accountId: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthPayload;
}

export function signToken(payload: AuthPayload, secret: string): string {
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export function requireAuth(secret: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    try {
      const decoded = jwt.verify(token, secret) as AuthPayload;
      req.auth = { accountId: decoded.accountId, email: decoded.email };
      next();
    } catch {
      res.status(401).json({ error: 'Session invalide ou expirée.' });
    }
  };
}
