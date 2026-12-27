import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
export declare function validateBody<T>(schema: ZodSchema<T>): (req: Request, res: Response, next: NextFunction) => void;
export declare function validateQuery<T>(schema: ZodSchema<T>): (req: Request, res: Response, next: NextFunction) => void;
export declare function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void;
