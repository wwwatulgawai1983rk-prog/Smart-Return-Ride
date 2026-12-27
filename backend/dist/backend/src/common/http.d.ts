import { Response } from 'express';
export declare class AppError extends Error {
    readonly statusCode: number;
    readonly code: string;
    readonly details?: unknown | undefined;
    constructor(statusCode: number, code: string, message: string, details?: unknown | undefined);
}
export declare function sendSuccess<T>(res: Response, data: T, message?: string, statusCode?: number, meta?: {
    page?: number;
    limit?: number;
    total?: number;
}): Response;
export declare function sendError(res: Response, statusCode: number, code: string, message: string, details?: unknown): Response;
