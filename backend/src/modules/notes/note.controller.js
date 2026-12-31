// @ts-check

import {
    createNote,
    getAllNotes,
    getNoteById,
    updateNote,
    deleteNote
} from "./note.service.js";

import { asyncHandler } from "../../utils/asyncHandler.js";

/** @typedef {import("express").Request & { user: { _id: any } }} NoteRequest */

export const createNoteController = asyncHandler(async (req, res) => {
    const note = await createNote(/** @type {NoteRequest} */ (req).user._id, req.body);

    res.status(201).json({
        success: true,
        message: "Note created successfully.",
        data: note
    });
});

export const getAllNotesController = asyncHandler(async (req, res) => {
    const notes = await getAllNotes(/** @type {NoteRequest} */ (req).user._id);

    res.status(200).json({
        success: true,
        data: notes
    });
});

export const getNoteByIdController = asyncHandler(async (req, res) => {
    const noteId = /** @type {string} */ (req.params.id);
    const note = await getNoteById(noteId, /** @type {NoteRequest} */ (req).user._id);

    res.status(200).json({
        success: true,
        data: note
    });
});

export const updateNoteController = asyncHandler(async (req, res) => {
    const noteId = /** @type {string} */ (req.params.id);
    const note = await updateNote(
        noteId,
        /** @type {NoteRequest} */ (req).user._id,
        req.body
    );

    res.status(200).json({
        success: true,
        message: "Note updated successfully.",
        data: note
    });
});

export const deleteNoteController = asyncHandler(async (req, res) => {
    const noteId = /** @type {string} */ (req.params.id);
    await deleteNote(noteId, /** @type {NoteRequest} */ (req).user._id);

    res.status(200).json({
        success: true,
        message: "Note deleted successfully."
    });
});
