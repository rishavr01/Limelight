
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("./models/User");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"]
  }
});

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true
}));

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "LIMELIGHT ERP Backend is Running"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
});

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/work-images", require("./routes/workImageRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/records", require("./routes/recordRoutes"));

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("role status passwordChangedAt");
    if (!user || user.status !== "active") return next(new Error("Account is inactive"));
    if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) return next(new Error("Session expired"));
    socket.data.userId = String(user._id);
    next();
  } catch (error) { next(new Error("Invalid authentication")); }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.data.userId}`);
  console.log("ERP client connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("ERP client disconnected:", socket.id);
  });
});

app.set("io", io);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

app.use((error, req, res, next) => {
  const status = error.code === 11000 ? 409 : error.code === "LIMIT_FILE_SIZE" ? 413 : error.name === "ValidationError" || error.name === "CastError" ? 400 : error.status || 500;
  if (status >= 500) console.error("ERP request error:", error.message);
  const message = status === 409 ? "A record with that unique value already exists" : status === 400 ? error.message : status >= 500 ? "Internal server error" : error.message;
  res.status(status).json({ success: false, message });
});

const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected Successfully");
    server.listen(PORT, () => {
      console.log(`LIMELIGHT ERP Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  });
