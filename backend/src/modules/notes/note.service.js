
import mongoose from "mongoose";
import Note from "../../models/Note.js";
import ApiError from "../../errors/ApiError.js";
import logger from "../../config/logger.js";

export const createNote = async (userId, noteData) => {
    const note = await Note.create({
        ...noteData,
        user: userId
    });

    logger.info(
        { userId: userId.toString(), noteId: note._id.toString() },
        "Note created successfully"
    );

    return note;
};


export const getAllNotes = async (userId) => {
    return await Note.find({ user: userId })
        .sort({ updatedAt: -1 });
};

export const getNoteById = async (noteId, userId) => {
    if (!mongoose.isValidObjectId(noteId)) {
        throw new ApiError(400, "Invalid note ID.");
    }

    const note = await Note.findOne({
        _id: noteId,
        user: userId
    });

    if (!note) {
        throw new ApiError(404, "Note not found.");
    }

    return note;
};

export const updateNote = async (noteId, userId, updateData) => {
    if (!mongoose.isValidObjectId(noteId)) {
        throw new ApiError(400, "Invalid note ID.");
    }

    const note = await Note.findOneAndUpdate(
        {
            _id: noteId,
            user: userId
        },
        { $set: updateData },
        {
            new: true,
            runValidators: true
        }
    );

    if (!note) {
        throw new ApiError(404, "Note not found.");
    }

    logger.info(
    { userId: userId.toString(), noteId: note._id.toString() },
    "Note updated successfully"
);

    return note;
};

export const deleteNote = async (noteId, userId) => {
    if (!mongoose.isValidObjectId(noteId)) {
        throw new ApiError(400, "Invalid note ID.");
    }

    const note = await Note.findOneAndDelete({
        _id: noteId,
        user: userId
    });

    if (!note) {
        throw new ApiError(404, "Note not found.");
    }

    logger.info(
    { userId: userId.toString(), noteId: note._id.toString() },
    "Note deleted successfully"
);

    return note;
};
