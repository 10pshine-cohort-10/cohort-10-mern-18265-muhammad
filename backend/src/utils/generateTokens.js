import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { getAccessTokenExpiresIn } from "../config/auth.js";

export const generateAccessToken = (userId, sessionId) => {
    return jwt.sign(
        {
            sub: userId.toString(),
            sid: sessionId.toString()
        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: getAccessTokenExpiresIn()
        }
    );
};

export const generateRefreshToken = () => {
    return crypto.randomBytes(64).toString("hex");
};

export const hashRefreshToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};