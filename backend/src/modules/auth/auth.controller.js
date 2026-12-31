// @ts-check
import { asyncHandler } from "../../utils/asyncHandler.js";
import { registerSchema } from "./auth.validation.js";
import { registerUser as registerUserService } from "./auth.service.js";
import ApiError from "../../errors/ApiError.js";
import { loginSchema } from "./auth.validation.js";
import { loginUser as loginUserService } from "./auth.service.js";
import { refreshSession } from "./auth.service.js";
import { logoutSession, logoutAllSessions } from "./auth.service.js";
import {
    getAccessTokenCookieOptions,
    getRefreshTokenCookieOptions,
    getClearCookieOptions
} from "../../utils/cookieOptions.js";


export const registerUser = asyncHandler(async (req, res) => {
    const safeInput = registerSchema.safeParse(req.body);

    if (!safeInput.success) {
        throw new ApiError(400, safeInput.error.issues[0].message);
    }

    const user = await registerUserService(safeInput.data);

    res.status(201).json({
        success: true,
        message: "Registration successful.",
        data: user
    });
});


export const login = asyncHandler(async (req, res) => {
    const safeInput = loginSchema.safeParse(req.body);

    if (!safeInput.success) {
        throw new ApiError(400, safeInput.error.issues[0].message);
    }


    const result = await loginUserService(safeInput.data, {
        userAgent: req.get("user-agent"),
        ipAddress: req.ip
    });

    res.cookie("accessToken", result.accessToken, getAccessTokenCookieOptions(result.accessToken));


    res.cookie("refreshToken", result.refreshToken, getRefreshTokenCookieOptions());


    res.status(200).json({
        success: true,
        message: "Login successful.",
        data: { user: result.user }
    });
});



export const refreshAccessToken = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies.refreshToken;

    if (typeof refreshToken !== "string" || refreshToken.trim().length === 0) {
        throw new ApiError(401, "Refresh token is missing.");
    }

    const result = await refreshSession(refreshToken);

    res.cookie("accessToken", result.accessToken, getAccessTokenCookieOptions(result.accessToken));

    res.cookie(
        "refreshToken",
        result.refreshToken,
        getRefreshTokenCookieOptions({ expiresAt: result.refreshTokenExpiresAt })
    );

    res.status(200).json({
        success: true, message: "Tokens refreshed successfully."
    });
});


export const logout = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies.refreshToken;

    if (typeof refreshToken === "string" && refreshToken.trim().length > 0) {
        await logoutSession(refreshToken);
    }

    const cookieOptions = getClearCookieOptions();

    res.clearCookie("accessToken", cookieOptions);
    res.clearCookie("refreshToken", cookieOptions);

    res.status(200).json({
        success: true,
        message: "Logout successful."
    });
});

export const logoutAll = asyncHandler(async (req, res) => {
    const authReq = /** @type {import("express").Request & { user: { _id: import("mongoose").Types.ObjectId | string } }} */ (req);
    const revokedSessions = await logoutAllSessions(authReq.user._id);

    const cookieOptions = getClearCookieOptions();

    res.clearCookie("accessToken", cookieOptions);
    res.clearCookie("refreshToken", cookieOptions);

    res.status(200).json({
        success: true,
        message: "Logged out from all sessions successfully.",
        data: { revokedSessions }
    });
});
