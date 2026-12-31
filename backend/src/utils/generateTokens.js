// @ts-check
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { getAccessTokenExpiresIn } from "../config/auth.js";

const SESSION_ID_PATTERN = /^[a-f0-9]{24}$/i;
const RANDOM_PART_PATTERN = /^[a-f0-9]+$/i;
const SIGNATURE_PATTERN = /^[a-f0-9]{64}$/i;

/** @returns {string} */
const getRefreshTokenSecret = () => {
    const secret = process.env.REFRESH_TOKEN_SECRET?.trim();

    if (!secret) {
        throw new Error("REFRESH_TOKEN_SECRET is missing or empty.");
    }

    return secret;
};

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

/**
 * @param {string | import("mongoose").Types.ObjectId} sessionId
 * @returns {string}
 */
export const generateRefreshToken = (sessionId) => {
    const normalizedSessionId = sessionId.toString();
    const randomPart = crypto.randomBytes(32).toString("hex");
    const payload = `${normalizedSessionId}.${randomPart}`;
    const signature = crypto
        .createHmac("sha256", getRefreshTokenSecret())
        .update(payload)
        .digest("hex");

    return `${payload}.${signature}`;
};

/**
 * @param {string} token
 * @returns {{ sessionId: string; tokenHash: string } | null}
 */
export const verifyRefreshToken = (token) => {
    if (typeof token !== "string") {
        return null;
    }

    const parts = token.split(".");

    if (parts.length !== 3) {
        return null;
    }

    const [sessionId, randomPart, signature] = parts;

    if (
        !SESSION_ID_PATTERN.test(sessionId) ||
        !RANDOM_PART_PATTERN.test(randomPart) ||
        !SIGNATURE_PATTERN.test(signature)
    ) {
        return null;
    }

    const payload = `${sessionId}.${randomPart}`;
    const expectedSignature = crypto
        .createHmac("sha256", getRefreshTokenSecret())
        .update(payload)
        .digest();
    const providedSignature = Buffer.from(signature, "hex");

    if (
        providedSignature.length !== expectedSignature.length ||
        !crypto.timingSafeEqual(providedSignature, expectedSignature)
    ) {
        return null;
    }

    return {
        sessionId,
        tokenHash: hashRefreshToken(token)
    };
};

/**
 * @param {string} token
 * @returns {string}
 */
export const hashRefreshToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};
