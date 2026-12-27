"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBody = validateBody;
exports.validateQuery = validateQuery;
exports.errorHandler = errorHandler;
const zod_1 = require("zod");
const http_1 = require("../common/http");
function validateBody(schema) {
    return (req, res, next) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            (0, http_1.sendError)(res, 400, 'VALIDATION_ERROR', 'Invalid request body', formatZodErrors(parsed.error));
            return;
        }
        req.body = parsed.data;
        next();
    };
}
function validateQuery(schema) {
    return (req, res, next) => {
        const parsed = schema.safeParse(req.query);
        if (!parsed.success) {
            (0, http_1.sendError)(res, 400, 'VALIDATION_ERROR', 'Invalid query parameters', formatZodErrors(parsed.error));
            return;
        }
        req.query = parsed.data;
        next();
    };
}
function formatZodErrors(error) {
    return error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message,
    }));
}
function errorHandler(err, _req, res, _next) {
    if (err instanceof http_1.AppError) {
        (0, http_1.sendError)(res, err.statusCode, err.code, err.message, err.details);
        return;
    }
    if (err instanceof zod_1.ZodError) {
        (0, http_1.sendError)(res, 400, 'VALIDATION_ERROR', 'Validation failed', formatZodErrors(err));
        return;
    }
    console.error('[Error]', err);
    (0, http_1.sendError)(res, 500, 'INTERNAL_ERROR', err.message || 'Internal server error');
}
//# sourceMappingURL=validate.js.map