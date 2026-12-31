// @ts-check
import { asyncHandler } from "../../utils/asyncHandler.js";

/** @typedef {import("express").Request & { user: { _id: any; name?: string; email?: string; createdAt?: Date } }} CurrentUserRequest */

export const getCurrentUser = asyncHandler((req, res) => {
    const authReq = /** @type {CurrentUserRequest} */ (req);

    res.status(200).json({
        success: true,
        message: "User profile fetched successfully.",
        data: {
            user: {
                id: authReq.user._id,
                name: authReq.user.name,
                email: authReq.user.email,
                createdAt: authReq.user.createdAt
            }
        }
    });
});
