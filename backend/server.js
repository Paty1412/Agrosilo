require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const siloRoutes = require("./routes/silos");
const sensorRoutes = require("./routes/sensors");
const alertRoutes = require("./routes/alerts");
const reportRoutes = require("./routes/reports");
const thingSpeakRoutes = require("./routes/thingspeak");
const telegramRoutes = require("./routes/telegram"); // <--- NOVO

const { startAlertNotifierJob } = require("./jobs/alertNotifier"); // <--- NOVO

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true, useUnifiedTopology: true,
}).then(() => {
  console.log("Connected to MongoDB");
  // inicia o job do Telegram quando DB estiver ok
  startAlertNotifierJob(); // <--- NOVO
}).catch((error) => {
  console.error("MongoDB connection error:", error);
});

app.use("/api/auth", authRoutes);
const { auth, adminAuth } = require("./middleware/auth");

app.use("/api/users", auth, adminAuth, userRoutes);
app.use("/api/silos", auth, siloRoutes);
app.use("/api/sensors", auth, sensorRoutes);
app.use("/api/alerts", auth, alertRoutes);
app.use("/api/reports", auth, reportRoutes);
app.use("/api/thingspeak", auth, thingSpeakRoutes);
app.use("/api/telegram", telegramRoutes); // <--- NOVO

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
