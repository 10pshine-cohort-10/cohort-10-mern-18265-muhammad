// @ts-check

const DEFAULT_ACCESS_TOKEN_EXPIRES_IN = "15m";
const DEFAULT_REFRESH_TOKEN_EXPIRES_IN_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** @returns {string} */
export const getAccessTokenExpiresIn = () => {
    const value = process.env.ACCESS_TOKEN_EXPIRES_IN?.trim();

    return value || DEFAULT_ACCESS_TOKEN_EXPIRES_IN;
};

/** @returns {number} */
export const getRefreshTokenExpiresInDays = () => {
    const parsed = Number(process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS);

    return Number.isInteger(parsed) && parsed > 0
        ? parsed
        : DEFAULT_REFRESH_TOKEN_EXPIRES_IN_DAYS;
};

/** @returns {number} */
export const getRefreshTokenMaxAgeMs = () => {
    return getRefreshTokenExpiresInDays() * MS_PER_DAY;
};
