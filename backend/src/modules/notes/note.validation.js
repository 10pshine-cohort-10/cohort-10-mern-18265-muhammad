// @ts-check
import { z } from "zod";

export const createNoteSchema = z.object({
    title: z
        .string()
        .trim()
        .min(1, "Note title is required")
        .max(120, "Title cannot exceed 120 characters"),

    content: z
        .string()
        .max(100000, "Note content is too long")
        .optional()
        .default("")
});

export const updateNoteSchema = z.object({
    title: z
        .string()
        .trim()
        .min(1, "Note title cannot be empty")
        .max(120, "Title cannot exceed 120 characters")
        .optional(),

    content: z
        .string()
        .max(100000, "Note content is too long")
        .optional()
}).refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required to update a note"
);
