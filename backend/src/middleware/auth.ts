import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { AppError } from '../common/http';
import { repo } from '../db/repository';
import { UserRole } from '../types/domain';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  phone?: string | null;
  email?: string | null;
  type: 'access' | 'refresh';
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
        phone: string | null;
        email: string | null;
        full_name: string;
      };
    }
  }
}

export function signAccessToken(user: {
  id: string;
  role: UserRole;
  phone?: string | null;
  email?: string | null;
}): string {
  return jwt.sign(
    { sub: user.id, role: user.role, phone: user.phone ?? null, email: user.email ?? null, type: 'access' },
    ENV.JWT_SECRET,
    { expiresIn: ENV.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export function signRefreshToken(user: { id: string; role: UserRole }): string {
  return jwt.sign(
    { sub: user.id, role: user.role, type: 'refresh' },
    ENV.JWT_REFRESH_SECRET,
    { expiresIn: ENV.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header'));
    }
    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, ENV.JWT_SECRET) as AuthTokenPayload;
    if (decoded.type !== 'access') {
      return next(new AppError(401, 'INVALID_TOKEN', 'Invalid token type'));
    }

    const user = await repo.findUserById(decoded.sub);
    if (!user) {
      return next(new AppError(401, 'USER_NOT_FOUND', 'User account no longer exists'));
    }
    if (user.is_blocked) {
      return next(new AppError(403, 'ACCOUNT_BLOCKED', user.block_reason || 'Account is blocked'));
    }

    req.user = {
      id: user.id,
      role: user.role,
      phone: user.phone,
      email: user.email,
      full_name: user.full_name,
    };
    next();
  } catch (err) {
    next(new AppError(401, 'TOKEN_EXPIRED_OR_INVALID', 'Access token is invalid or expired'));
  }
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  return authenticate(req, _res, next);
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', `Role '${req.user.role}' is not permitted for this action`)
      );
    }
    next();
  };
}

export async function requireVerifiedDriver(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user || req.user.role !== 'driver') {
    return next(new AppError(403, 'FORBIDDEN', 'Driver role required'));
  }
  // Auto-verified for open public usage
  next();
}
