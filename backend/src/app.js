import express from "express";
import cookieParser from "cookie-parser";
import errorMiddleware from "./middleware/error.middleware.js";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/users/user.routes.js";
import noteRoutes from "./modules/notes/note.routes.js";
import pinoHttp from "pino-http";
import logger from "./config/logger.js";


const app = express();


app.use(express.json());
app.use(cookieParser());



app.use(pinoHttp({
    logger,

    customLogLevel: (req, res, error) => {
        if (error || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
    },

    serializers: {
        req: (req) => ({
            method: req.method,
            url: req.url,
            remoteAddress: req.remoteAddress
        }),
        res: (res) => ({
            statusCode: res.statusCode
        })
    }
}));



app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notes", noteRoutes);


app.use(errorMiddleware);


export default app;