// @ts-check
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Session from "../models/Session.js";
import ApiError from "../errors/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const protect = asyncHandler(async (req, res, next) => {
    const accessToken = req.cookies?.accessToken;

    if (!accessToken) {
        throw new ApiError(401, "Not authorized.");
    }

    /** @type {import("jsonwebtoken").JwtPayload} */
    let decoded;

    try {
        const secret = /** @type {import("jsonwebtoken").Secret} */ (process.env.ACCESS_TOKEN_SECRET);
        const verified = jwt.verify(accessToken, secret);

        if (typeof verified === "string") {
            throw new ApiError(401, "Invalid access token.");
        }

        decoded = verified;
    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        if (error instanceof Error && error.name === "TokenExpiredError") {
            throw new ApiError(401, "Access token has expired.");
        }

        if (error instanceof Error && error.name === "JsonWebTokenError") {
            throw new ApiError(401, "Invalid access token.");
        }

        throw new ApiError(401, "Could not verify access token.");
    }

    const session = await Session.findOne({
        _id: decoded.sid,
        user: decoded.sub,
        revokedAt: null,
        expiresAt: { $gt: new Date() }
    });

    if (!session) {
        throw new ApiError(401, "Session expired or revoked. Please login again.");
    }

    const user = await User.findById(decoded.sub);

    if (!user) {
        throw new ApiError(401, "User no longer exists. Please login again.");
    }

    const authReq = /** @type {import("express").Request & { user?: any; sessionId?: any }} */ (req);
    authReq.user = user;
    authReq.sessionId = session._id;

    next();
});
