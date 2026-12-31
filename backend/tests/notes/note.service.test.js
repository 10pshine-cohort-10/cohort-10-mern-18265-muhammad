// @ts-check
import { expect } from "chai";
import sinon from "sinon";

import NoteModel from "../../src/models/Note.js";

/** @type {any} */
const Note = NoteModel;
import {
    createNote,
    getAllNotes,
    getNoteById,
    updateNote,
    deleteNote
} from "../../src/modules/notes/note.service.js";

const userId = "507f1f77bcf86cd799439011";
const noteId = "507f1f77bcf86cd799439012";

describe("Notes Service", () => {

    afterEach(() => {
        sinon.restore();
    });

    describe("createNote", () => {

        it("should create a note for the specified user", async () => {
            const noteData = {
                title: "Test Note",
                content: "Testing note creation"
            };

            const createStub = sinon.stub(Note, "create").resolves({
                _id: noteId,
                ...noteData,
                user: userId
            });

            const result = await createNote(userId, noteData);

            expect(result.title).to.equal("Test Note");
            expect(result.content).to.equal("Testing note creation");
            expect(createStub.calledOnce).to.equal(true);

            expect(createStub.firstCall.args[0].user).to.equal(userId);
        });

    });

    describe("getAllNotes", () => {

        it("should return only notes belonging to the specified user", async () => {
            const notes = [
                { _id: noteId, title: "My Note", user: userId }
            ];

            const sortStub = sinon.stub().resolves(notes);

            const findStub = sinon.stub(Note, "find").returns({
                sort: sortStub
            });

            const result = await getAllNotes(userId);

            expect(result).to.deep.equal(notes);
            expect(findStub.calledOnceWithExactly({ user: userId })).to.equal(true);
            expect(sortStub.calledOnceWithExactly({ updatedAt: -1 })).to.equal(true);
        });

    });

    describe("getNoteById", () => {

        it("should return a note belonging to the specified user", async () => {
            const note = {
                _id: noteId,
                title: "My Note",
                user: userId
            };

            const findStub = sinon.stub(Note, "findOne").resolves(note);

            const result = await getNoteById(noteId, userId);

            expect(result).to.deep.equal(note);

            expect(findStub.calledOnceWithExactly({
                _id: noteId,
                user: userId
            })).to.equal(true);
        });

        it("should reject access if the note belongs to another user or does not exist", async () => {
            sinon.stub(Note, "findOne").resolves(null);

            /** @type {any} */ let caughtError;

            try {
                await getNoteById(noteId, userId);
            } catch (error) {
                caughtError = error;
            }

            expect(caughtError).to.exist;
            expect(caughtError.statusCode).to.equal(404);
            expect(caughtError.message).to.equal("Note not found.");
        });

        it("should reject an invalid note ID", async () => {
            const findStub = sinon.stub(Note, "findOne");

            /** @type {any} */ let caughtError;

            try {
                await getNoteById("invalid-id", userId);
            } catch (error) {
                caughtError = error;
            }

            expect(caughtError).to.exist;
            expect(caughtError.statusCode).to.equal(400);
            expect(findStub.called).to.equal(false);
        });

    });

    describe("updateNote", () => {

        it("should update a note belonging to the specified user", async () => {
            const updateData = {
                title: "Updated Note"
            };

            const updatedNote = {
                _id: noteId,
                title: "Updated Note",
                user: userId
            };

            const updateStub = sinon.stub(Note, "findOneAndUpdate")
                .resolves(updatedNote);

            const result = await updateNote(noteId, userId, updateData);

            expect(result).to.deep.equal(updatedNote);

            expect(updateStub.firstCall.args[0]).to.deep.equal({
                _id: noteId,
                user: userId
            });

            expect(updateStub.firstCall.args[1]).to.deep.equal({
                $set: updateData
            });

            expect(updateStub.firstCall.args[2]).to.deep.equal({
                new: true,
                runValidators: true
            });
        });

        it("should reject updating another user's note", async () => {
            sinon.stub(Note, "findOneAndUpdate").resolves(null);

            /** @type {any} */ let caughtError;

            try {
                await updateNote(noteId, userId, {
                    title: "Unauthorized update"
                });
            } catch (error) {
                caughtError = error;
            }

            expect(caughtError).to.exist;
            expect(caughtError.statusCode).to.equal(404);
        });

    });

    describe("deleteNote", () => {

        it("should delete a note belonging to the specified user", async () => {
            const note = {
                _id: noteId,
                title: "My Note",
                user: userId
            };

            const deleteStub = sinon.stub(Note, "findOneAndDelete")
                .resolves(note);

            const result = await deleteNote(noteId, userId);

            expect(result).to.deep.equal(note);

            expect(deleteStub.calledOnceWithExactly({
                _id: noteId,
                user: userId
            })).to.equal(true);
        });

        it("should reject deleting another user's note", async () => {
            sinon.stub(Note, "findOneAndDelete").resolves(null);

            /** @type {any} */ let caughtError;

            try {
                await deleteNote(noteId, userId);
            } catch (error) {
                caughtError = error;
            }

            expect(caughtError).to.exist;
            expect(caughtError.statusCode).to.equal(404);
        });

    });

});
