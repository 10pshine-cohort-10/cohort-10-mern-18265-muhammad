// @ts-check
import bcrypt from "bcryptjs";
import User from "../../models/User.js";
import logger from "../../config/logger.js";

import Session from "../../models/Session.js";
import ApiError from "../../errors/ApiError.js";
import { generateAccessToken, generateRefreshToken, hashRefreshToken } from "../../utils/generateTokens.js";
import { getRefreshTokenMaxAgeMs } from "../../config/auth.js";

const DUMMY_PASSWORD_HASH = "$2b$12$G3ZJzpa6QENeFwxq9VUZ7eSdnND3chGJuBIXS82ci8MC8xg/Hj.dC";
const MAX_PREVIOUS_REFRESH_TOKEN_HASHES = 50;
const REFRESH_TOKEN_REUSE_GRACE_MS = 10 * 1000;



/**
 * @param {{ name: string; email: string; password: string }} input
 * @returns {Promise<{ id: any; name: string; email: string }>}
 */
export const registerUser = async ({ name, email, password }) => {
    const existingUser = await User.findOne({ email });

    if (existingUser) {
        throw new ApiError(409, "Email already exists.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({ name,  email,  password: hashedPassword });

    logger.info(
    { userId: user._id.toString() },
    "User registered successfully"
);

    return { id: user._id, name: user.name, email: user.email };
};


/**
 * @param {{ email: string; password: string }} credentials
 * @param {{ userAgent?: string; ipAddress?: string }} [metadata]
 * @returns {Promise<{ accessToken: string; refreshToken: string; user: { id: any; name: string; email: string } }>}
 */
export const loginUser = async ({ email, password }, metadata = {}) => {
    const user = await User.findOne({ email }).select("+password");

    if (!user) {
        await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
        throw new ApiError(401, "Invalid email or password.");
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
        throw new ApiError(401, "Invalid email or password.");
    }

    const refreshToken = generateRefreshToken();

    const expiresAt = new Date(Date.now() + getRefreshTokenMaxAgeMs());

    const session = await Session.create({
        user: user._id,
        refreshTokenHash: hashRefreshToken(refreshToken),
        expiresAt,
        userAgent: metadata.userAgent?.slice(0, 500),
        ipAddress: metadata.ipAddress
    });

    const accessToken = generateAccessToken(user._id, session._id);

    logger.info(
    {
        userId: user._id.toString(),
        sessionId: session._id.toString()
    },
    "User logged in successfully"
);


    return {
        accessToken, refreshToken,
        user: {
            id: user._id,  name: user.name,  email: user.email
        }
    };

};

/**
 * @param {string} tokenHash
 * @returns {Promise<boolean>}
 */
const revokeReusedSession = async (tokenHash) => {
    const reusedSession = await Session.findOne({
        previousRefreshTokenHashes: tokenHash,
        revokedAt: null
    }).select("+previousRefreshTokenHashes");

    if (!reusedSession) {
        return false;
    }

    const previousTokenHashes = reusedSession.previousRefreshTokenHashes || [];
    const latestHistoricalTokenHash = previousTokenHashes[previousTokenHashes.length - 1];
    // Only the most recently rotated token gets the grace period; a delayed request with an older token revokes the session.
    const isLatestHistoricalToken = latestHistoricalTokenHash === tokenHash;

    const lastUsedAtMs = reusedSession.lastUsedAt
        ? new Date(reusedSession.lastUsedAt).getTime()
        : 0;

    const isRecentRotation = isLatestHistoricalToken &&
        Number.isFinite(lastUsedAtMs) &&
        Date.now() - lastUsedAtMs < REFRESH_TOKEN_REUSE_GRACE_MS;

    if (isRecentRotation) {
        return false;
    }

    const revokedSession = await Session.findOneAndUpdate(
        {
            _id: reusedSession._id,
            previousRefreshTokenHashes: tokenHash,
            revokedAt: null
        },
        {
            $set: {
                revokedAt: new Date(),
                revokeReason: "reuse_detected"
            }
        }
    );

    return Boolean(revokedSession);
};


/**
 * @param {string} refreshToken
 * @returns {Promise<{ accessToken: string; refreshToken: string; refreshTokenExpiresAt: Date }>}
 */
export const refreshSession = async (refreshToken) => {
    const oldTokenHash = hashRefreshToken(refreshToken);

    const session = await Session.findOne({
        refreshTokenHash: oldTokenHash,
        revokedAt: null,
        expiresAt: { $gt: new Date() }
    });

    if (!session) {
        const reusedSession = await revokeReusedSession(oldTokenHash);

        if (reusedSession) {
            throw new ApiError(401, "Refresh token reuse detected. Please login again.");
        }

        throw new ApiError(401, "Invalid or expired refresh token. Please login again.");
    }

    const user = await User.findById(session.user);

    if (!user) {
        throw new ApiError(401, "User no longer exists. Please login again.");
    }

    const accessToken = generateAccessToken(user._id, session._id);
    const newRefreshToken = generateRefreshToken();
    const newTokenHash = hashRefreshToken(newRefreshToken);

    const rotatedSession = await Session.findOneAndUpdate(
        {
            _id: session._id,
            refreshTokenHash: oldTokenHash,
            revokedAt: null,
            expiresAt: { $gt: new Date() }
        },
        {
            $set: {
                refreshTokenHash: newTokenHash, lastUsedAt: new Date()
            },
            $push: {
                previousRefreshTokenHashes: {
                    $each: [oldTokenHash],
                    $slice: -MAX_PREVIOUS_REFRESH_TOKEN_HASHES
                }
            }
        },
        {
            returnDocument: "after"
        }
    );

    if (!rotatedSession) {
        throw new ApiError(401, "Invalid or expired refresh token. Please login again.");
    }

    logger.info(
        {
            userId: user._id.toString(),
            sessionId: session._id.toString()
        },
        "Access token refreshed successfully"
    );

    return {
        accessToken,
        refreshToken: newRefreshToken,
        refreshTokenExpiresAt: rotatedSession.expiresAt
    };
};



/**
 * @param {string | undefined} refreshToken
 * @returns {Promise<void>}
 */
export const logoutSession = async (refreshToken) => {
    if (!refreshToken) {
        return;
    }

    const tokenHash = hashRefreshToken(refreshToken);

    const revokedSession = await Session.findOneAndUpdate(
        {
            $or: [
                { refreshTokenHash: tokenHash },
                { previousRefreshTokenHashes: tokenHash }
            ],
            revokedAt: null
        },
        {
            $set: {
                revokedAt: new Date(),  revokeReason: "logout"
            }
        }
    );

    if (revokedSession) {
        logger.info(
            { sessionId: revokedSession._id.toString() },
            "User logged out successfully"
        );
    }
};

/**
 * @param {string | import("mongoose").Types.ObjectId} userId
 * @returns {Promise<number>}
 */
export const logoutAllSessions = async (userId) => {
    const result = await Session.updateMany(
        {
            user: userId,
            revokedAt: null
        },
        {
            $set: {
                revokedAt: new Date(),
                revokeReason: "logout"
            }
        }
    );

    const revokedCount = result.modifiedCount ?? 0;

    if (revokedCount > 0) {
        logger.info(
            {
                userId: userId.toString(),
                revokedCount
            },
            "All user sessions logged out successfully"
        );
    }

    return revokedCount;
};
