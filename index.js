import dotenv from "dotenv";
import app from "./app.js";
import { connectDb } from "./config/db.js";
import { ensureOwnerInit } from "./utils/authutils/initializeOwner.js";


import authRoutes from "./routes/auth-Routes.js";



dotenv.config();

app.use("/api/auth", authRoutes);



const PORT = process.env.PORT || 5000;

connectDb().then (async() =>  {
    await ensureOwnerInit();
    app.listen(PORT, () => {
        console.log(`Server running on port ${process.env.PORT}`);
    })
});