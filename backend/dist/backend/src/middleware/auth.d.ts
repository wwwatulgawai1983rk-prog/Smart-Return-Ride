import { NextFunction, Request, Response } from 'express';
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
export declare function signAccessToken(user: {
    id: string;
    role: UserRole;
    phone?: string | null;
    email?: string | null;
}): string;
export declare function signRefreshToken(user: {
    id: string;
    role: UserRole;
}): string;
export declare function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void>;
export declare function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void>;
export declare function requireRole(...roles: UserRole[]): (req: Request, _res: Response, next: NextFunction) => void;
export declare function requireVerifiedDriver(req: Request, _res: Response, next: NextFunction): Promise<void>;
