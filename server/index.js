import express from "express";
import mongoose from "mongoose";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import patientRoute from "./routes/patientRoute.js";
import doctorRoute from "./routes/doctorRoute.js";
import cors from "cors"
import authRoute from "./routes/authRoute.js";
import wardRoute from "./routes/wardRoute.js";
import appointmentRoute from "./routes/appointmentRoute.js";
import pharmacyRoute from "./routes/pharmacyRoute.js";
import chatbotRoute from "./routes/chatbotRoute.js";
import { protect } from "./middleware/authMiddleware.js";

dotenv.config();

const openAIKey = typeof process.env.OPENAI_API_KEY === "string"
  ? process.env.OPENAI_API_KEY.trim()
  : "";
if (!openAIKey || /^replace(?:_|-)?with/i.test(openAIKey)) {
  console.warn("AI Assistant: OPENAI_API_KEY is missing or still has the example placeholder value.");
}

const app = express();

// Middleware
app.use(bodyParser.json());

// app.use(cors());
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((url) => url.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error("Not allowed by CORS"));
    },
  })
);
app.use(express.json());
// Test route
app.get("/", (req, res) => {
  res.send("Hospital API is running");
});

app.use("/api/auth", authRoute);          // public (login, register)
app.use("/api", protect, patientRoute);   // login shivay patient APIs chalnar nahit
app.use("/api", protect, wardRoute);
app.use("/api", protect, appointmentRoute);
app.use("/api", protect, pharmacyRoute);
app.use("/api", protect, chatbotRoute);
app.use("/api/doctor", doctorRoute)


const PORT = process.env.PORT || 7000;
const MONGOURL = process.env.MONGO_URL;

// MongoDB Connection
mongoose
  .connect(MONGOURL)
  .then(() => {
    console.log("DB Connected");

    app.listen(PORT, () => {
      console.log(`Server is running on port: ${PORT}`);
    });
  })
  .catch((error) => {
    console.log("MongoDB Connection Error:", error);
  });