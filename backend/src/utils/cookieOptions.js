import jwt from "jsonwebtoken";
import { getRefreshTokenMaxAgeMs } from "../config/auth.js";

const DEFAULT_ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;

const getBaseCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
});

export const getAccessTokenCookieOptions = (accessToken) => {
    const decoded = jwt.decode(accessToken);

    const maxAge = decoded?.exp && decoded?.iat
        ? (decoded.exp - decoded.iat) * 1000
        : DEFAULT_ACCESS_TOKEN_MAX_AGE_MS;

    return {
        ...getBaseCookieOptions(),
        maxAge
    };
};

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

export const getClearCookieOptions = () => getBaseCookieOptions();
