"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppError = void 0;
exports.sendSuccess = sendSuccess;
exports.sendError = sendError;
class AppError extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, code, message, details) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        this.name = 'AppError';
    }
}
exports.AppError = AppError;
function sendSuccess(res, data, message, statusCode = 200, meta) {
    const payload = {
        success: true,
        data,
    };
    if (message)
        payload.message = message;
    if (meta)
        payload.meta = meta;
    return res.status(statusCode).json(payload);
}
function sendError(res, statusCode, code, message, details) {
    return res.status(statusCode).json({
        success: false,
        error: {
            code,
            message,
            ...(details !== undefined ? { details } : {}),
        },
    });
}
//# sourceMappingURL=http.js.map