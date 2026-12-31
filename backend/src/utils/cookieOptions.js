// @ts-check
import jwt from "jsonwebtoken";
import { getRefreshTokenMaxAgeMs } from "../config/auth.js";

const DEFAULT_ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;

/** @returns {import("express").CookieOptions} */
const getBaseCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
});

/**
 * @param {string} accessToken
 * @returns {import("express").CookieOptions}
 */
export const getAccessTokenCookieOptions = (accessToken) => {
    const decoded = jwt.decode(accessToken);
    const payload = decoded && typeof decoded === "object" ? decoded : null;

    const maxAge = payload?.exp && payload?.iat
        ? (payload.exp - payload.iat) * 1000
        : DEFAULT_ACCESS_TOKEN_MAX_AGE_MS;

    return {
        ...getBaseCookieOptions(),
        maxAge
    };
};

/**
 * @param {{ expiresAt?: Date | string }} [options]
 * @returns {import("express").CookieOptions}
 */
export const getRefreshTokenCookieOptions = ({ expiresAt } = {}) => {
    let maxAge = getRefreshTokenMaxAgeMs();

    if (expiresAt) {
        const remaining = new Date(expiresAt).getTime() - Date.now();

        if (Number.isFinite(remaining)) {
            maxAge = Math.max(0, remaining);
        }
    }

    return {
        ...getBaseCookieOptions(),
        maxAge
    };
};

/** @returns {import("express").CookieOptions} */
export const getClearCookieOptions = () => getBaseCookieOptions();
