// @ts-check
import "dotenv/config";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import app from "./app.js";
import connectDB from "./config/db.js";

const PORT = process.env.PORT || 5000;
const VALID_NODE_ENVS = new Set(["development", "test", "production"]);

/**
 * @typedef {{
 *   port?: string | number;
 *   connect?: () => Promise<void>;
 *   listen?: (port: string | number, onListening: () => void) => import("node:http").Server;
 *   disconnect?: () => Promise<void>;
 *   log?: (message: string) => void;
 * }} StartServerOptions
 */

/**
 * @param {StartServerOptions} [options]
 * @returns {Promise<import("node:http").Server>}
 */
export const startServer = async (options = {}) => {
    const {
        port = PORT,
        connect = connectDB,
        listen = (listenPort, onListening) => app.listen(listenPort, onListening),
        disconnect = () => mongoose.disconnect(),
        log = console.log
    } = options;

    if (!process.env.ACCESS_TOKEN_SECRET?.trim()) {
        throw new Error("ACCESS_TOKEN_SECRET is missing or empty.");
    }

    if (!process.env.REFRESH_TOKEN_SECRET?.trim()) {
        throw new Error("REFRESH_TOKEN_SECRET is missing or empty.");
    }

    if (!process.env.NODE_ENV || !VALID_NODE_ENVS.has(process.env.NODE_ENV)) {
        throw new Error("NODE_ENV must be development, test, or production.");
    }

    try {
        await connect();

        return await new Promise((resolve, reject) => {
            /** @type {import("node:http").Server | undefined} */
            let server;
            let isListening = false;

            server = listen(port, () => {
                if (server) {
                    log(`Server running on port ${port}`);
                    resolve(server);
                } else {
                    isListening = true;
                }
            });

            server.once("error", reject);

            if (isListening && server) {
                log(`Server running on port ${port}`);
                resolve(server);
            }
        });
    } catch (error) {
        await disconnect().catch(() => {});
        throw error;
    }
};

const isMainModule = process.argv[1]
    ? import.meta.url === pathToFileURL(process.argv[1]).href
    : false;

if (isMainModule) {
    try {
        await startServer();
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
}
