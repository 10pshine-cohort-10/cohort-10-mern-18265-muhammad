// @ts-check
import mongoose from "mongoose";

/** @returns {Promise<void>} */
const connectDB = async () => {
    try {
        const mongoUri = process.env.MONGO_URI;

        if (!mongoUri) {
            throw new Error("MONGO_URI is missing or empty.");
        }

        await mongoose.connect(mongoUri);

        console.log("MongoDB connected successfully");
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("MongoDB connection failed:", message);
        process.exit(1);
    }
};


export default connectDB;
