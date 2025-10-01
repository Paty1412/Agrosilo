const express = require("express");
const router = express.Router();
const sensorController = require("../controllers/sensorController");

router.post("/data", (req, res) => sensorController.addData(req, res));

module.exports = router;
