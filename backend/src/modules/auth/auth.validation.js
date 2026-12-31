// @ts-check
import { z } from "zod";

export const registerSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Name must be at least 2 characters")
        .max(50, "Name cannot exceed 50 characters"),

    email: z
        .string()
        .trim()
        .max(254, "Email is too long")
        .email("Please provide a valid email")
        .toLowerCase(),
  
    password: z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(128, "Password cannot exceed 128 characters")
        .refine(
            (value) => Buffer.byteLength(value, "utf8") <= 72,
            "Password cannot exceed 72 bytes"
        )
        .regex(/[a-z]/, "Password must contain at least one lowercase letter")
        .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
        .regex(/[0-9]/, "Password must contain at least one number")
        .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character")

});



export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .min(1, "Email is required")
        .max(254, "Email is too long")
        .email("Please provide a valid email")
        .toLowerCase(),

   password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password is too long")
    .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 72,
        "Password cannot exceed 72 bytes"
    )
    .refine(value => value.trim().length > 0, {
        message: "Password cannot contain only spaces"
    })
});