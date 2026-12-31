// @ts-check
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import errorMiddleware from "./middleware/error.middleware.js";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/users/user.routes.js";
import noteRoutes from "./modules/notes/note.routes.js";
import { pinoHttp } from "pino-http";
import logger from "./config/logger.js";


const app = express();

const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many authentication attempts. Please try again later."
    }
});

app.use(helmet());
app.use(cors({
    origin: process.env.CLIENT_URL?.trim() || "http://localhost:5173",
    credentials: true
}));
app.use(express.json());
app.use(cookieParser());


app.use(pinoHttp({
    logger,

    /**
     * @param {import("node:http").IncomingMessage} req
     * @param {import("node:http").ServerResponse} res
     * @param {Error} [error]
     */
    customLogLevel: (req, res, error) => {
        if (error || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
    },

    serializers: {
        /** @param {import("express").Request & { remoteAddress?: string }} req */
        req: (req) => ({
            method: req.method,
            url: req.url,
            remoteAddress: req.remoteAddress
        }),
        /** @param {import("express").Response} res */
        res: (res) => ({
            statusCode: res.statusCode
        })
    }
}));

app.use("/api/auth/login", authRateLimiter);
app.use("/api/auth/register", authRateLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notes", noteRoutes);

/** @type {import("express").RequestHandler} */
const notFoundHandler = (req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found."
    });
};

app.use(notFoundHandler);

app.use(errorMiddleware);


export default app;
