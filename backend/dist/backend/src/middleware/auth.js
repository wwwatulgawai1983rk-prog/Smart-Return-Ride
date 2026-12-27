"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signAccessToken = signAccessToken;
exports.signRefreshToken = signRefreshToken;
exports.authenticate = authenticate;
exports.optionalAuth = optionalAuth;
exports.requireRole = requireRole;
exports.requireVerifiedDriver = requireVerifiedDriver;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const http_1 = require("../common/http");
const repository_1 = require("../db/repository");
function signAccessToken(user) {
    return jsonwebtoken_1.default.sign({ sub: user.id, role: user.role, phone: user.phone ?? null, email: user.email ?? null, type: 'access' }, env_1.ENV.JWT_SECRET, { expiresIn: env_1.ENV.JWT_ACCESS_EXPIRES_IN });
}
function signRefreshToken(user) {
    return jsonwebtoken_1.default.sign({ sub: user.id, role: user.role, type: 'refresh' }, env_1.ENV.JWT_REFRESH_SECRET, { expiresIn: env_1.ENV.JWT_REFRESH_EXPIRES_IN });
}
async function authenticate(req, _res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next(new http_1.AppError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header'));
        }
        const token = authHeader.slice(7).trim();
        const decoded = jsonwebtoken_1.default.verify(token, env_1.ENV.JWT_SECRET);
        if (decoded.type !== 'access') {
            return next(new http_1.AppError(401, 'INVALID_TOKEN', 'Invalid token type'));
        }
        const user = await repository_1.repo.findUserById(decoded.sub);
        if (!user) {
            return next(new http_1.AppError(401, 'USER_NOT_FOUND', 'User account no longer exists'));
        }
        if (user.is_blocked) {
            return next(new http_1.AppError(403, 'ACCOUNT_BLOCKED', user.block_reason || 'Account is blocked'));
        }
        req.user = {
            id: user.id,
            role: user.role,
            phone: user.phone,
            email: user.email,
            full_name: user.full_name,
        };
        next();
    }
    catch (err) {
        next(new http_1.AppError(401, 'TOKEN_EXPIRED_OR_INVALID', 'Access token is invalid or expired'));
    }
}
async function optionalAuth(req, _res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next();
    }
    return authenticate(req, _res, next);
}
function requireRole(...roles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new http_1.AppError(401, 'UNAUTHORIZED', 'Authentication required'));
        }
        if (!roles.includes(req.user.role)) {
            return next(new http_1.AppError(403, 'FORBIDDEN', `Role '${req.user.role}' is not permitted for this action`));
        }
        next();
    };
}
async function requireVerifiedDriver(req, _res, next) {
    if (!req.user || req.user.role !== 'driver') {
        return next(new http_1.AppError(403, 'FORBIDDEN', 'Driver role required'));
    }
    // Auto-verified for open public usage
    next();
}
//# sourceMappingURL=auth.js.map