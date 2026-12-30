import opsRoutes from './ops/routes.js';
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import tripRoutes from "./routes/tripRoutes.js";
import authRoutes from "./routes/authRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({ origin: "*" }));
app.use(express.json({limit: '512kb'}));
app.use('/api/ops', opsRoutes);

// Routes
app.use("/api/auth", authRoutes);
app.use("/api", tripRoutes);

app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    service: "AI Travel Booking System Backend",
    timestamp: new Date().toISOString(),
  });
});

// Connect Database & Start Server
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
});
