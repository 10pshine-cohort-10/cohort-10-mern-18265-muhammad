// @ts-check
import logger from "../config/logger.js";

/**
 * @param {unknown} error
 * @returns {string | undefined}
 */
const getStackFrames = (error) => {
    if (!(error instanceof Error) || typeof error.stack !== "string") {
        return undefined;
    }

    const frames = error.stack
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("at "));

    return frames.length ? frames.join("\n") : undefined;
};

/** @type {import("express").ErrorRequestHandler} */
const errorMiddleware = (error, req, res, next) => {
    const isDevelopment = process.env.NODE_ENV === "development";
    let statusCode = error.statusCode || error.status || 500;
    let message = error.message || "Internal Server Error";
    let errors = error.errors || [];

    // Malformed JSON request body
    if (error.type === "entity.parse.failed") {
        statusCode = 400;
        message = "Invalid JSON payload.";
        errors = [];
    }

    // JWT errors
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
        method: req.method,
        url: req.originalUrl,
        statusCode,
        errorName: error.name || "Error",
        stack: getStackFrames(error)
    };

    if (statusCode >= 500) {
        logger.error(logData, "Internal server error");
    } else if (statusCode >= 400) {
        logger.warn(logData, "Request failed");
    }

    // Hide unexpected server errors outside development
    if (statusCode >= 500 && !isDevelopment) {
        message = "Internal Server Error";
        errors = [];
    }

    res.status(statusCode).json({
        success: false,
        message,
        errors: errors.length ? errors : undefined,
        stack: isDevelopment
            ? error.stack
            : undefined
    });
};

export default errorMiddleware;
