require("dotenv").config();

const cors = require("cors");
const express = require("express");
const mongoose = require("mongoose");
const { createServer } = require("node:http");
const { Server } = require("socket.io");

const app = express();
const httpServer = createServer(app);
const port = Number(process.env.PORT) || 3000;
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim())
  : [
      "http://localhost:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5174",
    ];
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
  },
});

const recordSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    age: { type: Number, required: true, min: 0, validate: Number.isInteger },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
  },
  { timestamps: true },
);

const Record = mongoose.model("Record", recordSchema);

io.on("connection", (socket) => {
  console.log(`Socket.IO client connected: ${socket.id}`);
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      const error = new Error("Origin is not allowed by CORS.");
      error.status = 403;
      callback(error);
    },
  }),
);
app.use(express.json({ limit: "16kb" }));

function validateRecord(payload, { partial = false } = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { error: "Request body must be an object." };
  }

  const allowedFields = ["name", "age", "phone"];
  const fields = Object.keys(payload);
  if (fields.some((field) => !allowedFields.includes(field))) {
    return { error: "Only name, age, and phone fields are allowed." };
  }
  if (fields.length === 0 || (!partial && allowedFields.some((field) => !(field in payload)))) {
    return { error: "Name, age, and phone are required." };
  }

  const record = {};
  if ("name" in payload) {
    if (typeof payload.name !== "string" || !payload.name.trim()) {
      return { error: "Name must be a non-empty string." };
    }
    if (payload.name.trim().length > 100) {
      return { error: "Name must be 100 characters or fewer." };
    }
    record.name = payload.name.trim();
  }
  if ("age" in payload) {
    if (
      typeof payload.age !== "number" ||
      !Number.isInteger(payload.age) ||
      payload.age < 0
    ) {
      return { error: "Age must be a non-negative whole number." };
    }
    record.age = payload.age;
  }
  if ("phone" in payload) {
    if (typeof payload.phone !== "string" || !payload.phone.trim()) {
      return { error: "Phone must be a non-empty string." };
    }
    if (payload.phone.trim().length > 30) {
      return { error: "Phone must be 30 characters or fewer." };
    }
    record.phone = payload.phone.trim();
  }

  return { record };
}

function validateId(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    response.status(400).json({ message: "Invalid record ID." });
    return;
  }
  next();
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/records", async (_request, response, next) => {
  try {
    const records = await Record.find().sort({ createdAt: -1 }).lean();
    response.json({ records });
  } catch (error) {
    next(error);
  }
});

app.post("/api/records", async (request, response, next) => {
  const { record, error } = validateRecord(request.body);
  if (error) {
    response.status(400).json({ message: error });
    return;
  }

  try {
    const createdRecord = await Record.create(record);
    io.emit("records:changed");
    response.status(201).json({ record: createdRecord });
  } catch (requestError) {
    next(requestError);
  }
});

app.put("/api/records/:id", validateId, async (request, response, next) => {
  const { record, error } = validateRecord(request.body);
  if (error) {
    response.status(400).json({ message: error });
    return;
  }

  try {
    const updatedRecord = await Record.findByIdAndUpdate(request.params.id, record, {
      new: true,
      runValidators: true,
    });
    if (!updatedRecord) {
      response.status(404).json({ message: "Record not found." });
      return;
    }
    io.emit("records:changed");
    response.json({ record: updatedRecord });
  } catch (requestError) {
    next(requestError);
  }
});

app.patch("/api/records/:id", validateId, async (request, response, next) => {
  const { record, error } = validateRecord(request.body, { partial: true });
  if (error) {
    response.status(400).json({ message: error });
    return;
  }

  try {
    const updatedRecord = await Record.findByIdAndUpdate(request.params.id, record, {
      new: true,
      runValidators: true,
    });
    if (!updatedRecord) {
      response.status(404).json({ message: "Record not found." });
      return;
    }
    io.emit("records:changed");
    response.json({ record: updatedRecord });
  } catch (requestError) {
    next(requestError);
  }
});

app.delete("/api/records/:id", validateId, async (request, response, next) => {
  try {
    const deletedRecord = await Record.findByIdAndDelete(request.params.id);
    if (!deletedRecord) {
      response.status(404).json({ message: "Record not found." });
      return;
    }
    io.emit("records:changed");
    response.json({ message: "Record deleted successfully." });
  } catch (error) {
    next(error);
  }
});

app.use("/api", (_request, response) => {
  response.status(404).json({ message: "API endpoint not found." });
});

app.use((error, _request, response, _next) => {
  console.error("API request failed:", error);
  const status = error.status || (error.name === "ValidationError" ? 400 : 500);
  response.status(status).json({
    message: status === 500 ? "An unexpected server error occurred." : error.message,
  });
});

async function startServer() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing. Add it to server/.env before starting.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  httpServer.listen(port, () => {
    console.log(`CRUD API is running on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start the server:", error);
  process.exitCode = 1;
});
