
import dotenv from "dotenv";
import app from "./app.js";
import connectDB from "./config/db.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

try {
    if (!process.env.ACCESS_TOKEN_SECRET?.trim()) {
        throw new Error("ACCESS_TOKEN_SECRET is missing or empty.");
    }

    await connectDB();

    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });

} catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
}
