
import logger from "../config/logger.js";

const errorMiddleware = (error, req, res, next) => {
    let statusCode = error.statusCode || 500;
    let message = error.message || "Internal Server Error";
    let errors = error.errors || [];

    // jwt error
    if (error.name === "JsonWebTokenError") {
        statusCode = 401;
        message = "Invalid token.";
    }

    if (error.name === "TokenExpiredError") {
        statusCode = 401;
        message = "Token has expired.";
    }

    //  duplicate key erro
    if (error.code === 11000) {
        statusCode = 409;

        const field = Object.keys(error.keyPattern || {})[0];

        message = field
            ? `${field.charAt(0).toUpperCase() + field.slice(1)} already exists.`
            : "Resource already exists.";
    }

    // wrong mongo objectid
    if (error.name === "CastError") {
        statusCode = 400;
        message = "Invalid resource id.";
    }

    if (error.name === "ValidationError") {
        statusCode = 400;
        message = "Validation failed.";

        errors = Object.values(error.errors).map(
            (item) => item.message
        );
    }
    const logData = {
        err: error,
        method: req.method,
        url: req.originalUrl,
        statusCode
    };

    if (statusCode >= 500) {
        logger.error(logData, "Internal server error");
    } else if (statusCode >= 400) {
        logger.warn(logData, "Request failed");
    }

    if (statusCode >= 500 && process.env.NODE_ENV === "production") {
        message = "Internal Server Error";
        errors = [];
    }

    res.status(statusCode).json({
        success: false,
        message,
        errors: errors.length ? errors : undefined,
        stack: process.env.NODE_ENV === "production" ? undefined : error.stack
    });
};

export default errorMiddleware;
