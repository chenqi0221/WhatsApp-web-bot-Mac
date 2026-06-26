const logger = require('../utils/logger');

class AppError extends Error {
    constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

class BadRequestError extends AppError {
    constructor(message = '请求参数错误') {
        super(message, 400, 'BAD_REQUEST');
    }
}

class NotFoundError extends AppError {
    constructor(message = '资源不存在') {
        super(message, 404, 'NOT_FOUND');
    }
}

class UnauthorizedError extends AppError {
    constructor(message = '未授权') {
        super(message, 401, 'UNAUTHORIZED');
    }
}

class ConflictError extends AppError {
    constructor(message = '资源冲突') {
        super(message, 409, 'CONFLICT');
    }
}

class TooManyRequestsError extends AppError {
    constructor(message = '请求过于频繁') {
        super(message, 429, 'TOO_MANY_REQUESTS');
    }
}

function globalErrorHandler(err, req, res, _next) {
    const statusCode = err.statusCode || 500;
    const isDev = process.env.NODE_ENV === 'development';

    if (!err.isOperational) {
        logger.error('Unhandled error:', { message: err.message, stack: err.stack, url: req.originalUrl, method: req.method });
    }

    res.status(statusCode).json({
        success: false,
        error: {
            code: err.code || 'INTERNAL_ERROR',
            message: err.isOperational ? err.message : '服务器内部错误',
            ...(isDev && { stack: err.stack })
        }
    });
}

function notFoundHandler(req, res, next) {
    next(new NotFoundError(`路由 ${req.method} ${req.originalUrl} 不存在`));
}

module.exports = {
    AppError,
    BadRequestError,
    NotFoundError,
    UnauthorizedError,
    ConflictError,
    TooManyRequestsError,
    globalErrorHandler,
    notFoundHandler
};