// @ts-check
import pino from "pino";

const isDevelopment = process.env.NODE_ENV !== "production";

const logger = pino({
    level: process.env.LOG_LEVEL || (isDevelopment ? "debug" : "info"),

    redact: {
        paths: [
            "req.headers.cookie",
            "req.headers.authorization",
            "password",
            "refreshToken",
            "accessToken",
            "refreshTokenHash"
        ],
        censor: "[REDACTED]"
    },

    ...(isDevelopment && {
        transport: {
            target: "pino-pretty",
            options: {
                colorize: true,
                translateTime: "SYS:standard",
                ignore: "pid,hostname"
            }
        }
    })
});

export default logger;
