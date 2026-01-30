import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import cookieParser from 'cookie-parser';
import helmet from 'helmet';


dotenv.config();

const app = express();

//express.raw({type: "application/json"})

app.use(express.json());

//app.use("/api/payments", paymentRoutes);


const allowedOrigins = [
  "http://localhost:3000",
  "https://analyticsdevout.vercel.app",
  "https://analyticsdevouth.ankitkr.in",
  "https://narrativeiq.saultee.com"
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps or curl)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true, // if you need cookies or auth headers
  })
);

app.use(helmet());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));


export default app;