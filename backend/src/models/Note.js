// @ts-check
import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: [true, "Note title is required"],
            trim: true,
            maxlength: [120, "Title cannot exceed 120 characters"]
        },

        content: {
            type: String,
            default: "",
            maxlength: [100000, "Note content is too long"]
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    }
);


noteSchema.index({ user: 1, updatedAt: -1 });

const Note = mongoose.model("Note", noteSchema);

export default Note;
