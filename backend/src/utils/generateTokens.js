// @ts-check
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { getAccessTokenExpiresIn } from "../config/auth.js";

/**
 * @param {string | import("mongoose").Types.ObjectId} userId
 * @param {string | import("mongoose").Types.ObjectId} sessionId
 * @returns {string}
 */
export const generateAccessToken = (userId, sessionId) => {
    return jwt.sign(
        {
            sub: userId.toString(),
            sid: sessionId.toString()
        },
        /** @type {import("jsonwebtoken").Secret} */ (process.env.ACCESS_TOKEN_SECRET),
        {
            expiresIn: /** @type {import("jsonwebtoken").SignOptions["expiresIn"]} */ (getAccessTokenExpiresIn())
        }
    );
};

/** @returns {string} */
export const generateRefreshToken = () => {
    return crypto.randomBytes(64).toString("hex");
};

/**
 * @param {string} token
 * @returns {string}
 */
export const hashRefreshToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};
