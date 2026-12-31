// @ts-check
import express from "express";
import {
    createNoteController,
    getAllNotesController,
    getNoteByIdController,
    updateNoteController,
    deleteNoteController
} from "./note.controller.js";

import { protect } from "../../middleware/auth.middleware.js";
import {
    createNoteSchema,
    updateNoteSchema
} from "./note.validation.js";
import ApiError from "../../errors/ApiError.js";

const router = express.Router();


/**
 * @param {import("zod").ZodType} schema
 * @returns {import("express").RequestHandler}
 */
const validate = (schema) => (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
        return next(new ApiError(400, result.error.issues[0].message));
    }

    req.body = result.data;
    next();
};


router.use(protect);

router.route("/")
    .post(validate(createNoteSchema), createNoteController)
    .get(getAllNotesController);

router.route("/:id")
    .get(getNoteByIdController)
    .patch(validate(updateNoteSchema), updateNoteController)
    .delete(deleteNoteController);

export default router;
