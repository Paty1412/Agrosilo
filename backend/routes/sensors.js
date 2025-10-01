const express = require("express");
const router = express.Router();
const Sensor = require("../models/sensor");
const Silo = require("../models/silo");
const { auth } = require("../middleware/auth");
const sensorPipelineService = require("../services/sensorPipelineService"); // <--- import da pipeline

// ---------- NOVAS ROTAS (resumo + histórico) ----------

// Últimas leituras por sensor de um silo (para cards do dashboard)
router.get("/silo/:siloId/summary", auth, async (req, res) => {
  try {
    const silo = await Silo.findOne({ _id: req.params.siloId, user: req.user._id });
    if (!silo) return res.status(404).send({ error: "Silo not found or not authorized" });

    const sensors = await Sensor.find({ silo: silo._id }).lean();

    const summarized = sensors.map(s => {
      const last = s.data && s.data.length ? s.data[s.data.length - 1] : null;
      return {
        _id: s._id,
        type: s.type,
        lastValue: last ? last.value : null,
        lastTimestamp: last ? last.timestamp : null
      };
    });

    res.send({
      siloId: silo._id,
      sensors: summarized
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({ error: error.message });
  }
});

// Histórico de um sensor (para gráficos)
router.get("/:sensorId/history", auth, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || "200", 10), 2000);

    const sensor = await Sensor.findById(req.params.sensorId);
    if (!sensor) return res.status(404).send({ error: "Sensor not found" });

    const silo = await Silo.findOne({ _id: sensor.silo, user: req.user._id });
    if (!silo) return res.status(403).send({ error: "Access denied to this sensor" });

    const total = sensor.data.length;
    const start = Math.max(total - limit, 0);
    const slice = sensor.data.slice(start);

    slice.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    res.send({
      sensorId: sensor._id,
      type: sensor.type,
      points: slice.map(d => ({ t: d.timestamp, v: d.value }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({ error: error.message });
  }
});

// ---------- SUAS ROTAS ORIGINAIS (mantidas) ----------

// Add a new sensor to a silo
router.post("/:siloId", auth, async (req, res) => {
  try {
    const silo = await Silo.findOne({ _id: req.params.siloId, user: req.user._id });
    if (!silo) {
      return res.status(404).send({ error: "Silo not found or not authorized" });
    }
    const sensor = new Sensor({ ...req.body, silo: req.params.siloId });
    await sensor.save();
    silo.sensors.push(sensor._id);
    await silo.save();
    res.status(201).send(sensor);
  } catch (error) {
    res.status(400).send({ error: error.message });
  }
});

// Get all sensors for a specific silo
router.get("/:siloId", auth, async (req, res) => {
  try {
    const silo = await Silo.findOne({ _id: req.params.siloId, user: req.user._id });
    if (!silo) {
      return res.status(404).send({ error: "Silo not found or not authorized" });
    }
    const sensors = await Sensor.find({ silo: req.params.siloId });
    res.send(sensors);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// Get a specific sensor by ID
router.get("/details/:id", auth, async (req, res) => {
  try {
    const sensor = await Sensor.findById(req.params.id);
    if (!sensor) return res.status(404).send();

    const silo = await Silo.findOne({ _id: sensor.silo, user: req.user._id });
    if (!silo) return res.status(403).send({ error: "Access denied to this sensor" });

    res.send(sensor);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// Add sensor data (e.g., from IoT device) usando pipeline
router.post("/data/:id", async (req, res) => {
  try {
    const { value, timestamp } = req.body;
    const savedData = await sensorPipelineService.addData(req.params.id, { value, timestamp });
    res.send({ message: "Dado salvo com sucesso", data: savedData });
  } catch (error) {
    res.status(400).send({ error: error.message });
  }
});

// Update a sensor by ID
router.patch("/:id", auth, async (req, res) => {
  const updates = Object.keys(req.body);
  const allowedUpdates = ["type"];
  const isValidOperation = updates.every((update) => allowedUpdates.includes(update));

  if (!isValidOperation) {
    return res.status(400).send({ error: "Invalid updates!" });
  }

  try {
    const sensor = await Sensor.findById(req.params.id);
    if (!sensor) return res.status(404).send();

    const silo = await Silo.findOne({ _id: sensor.silo, user: req.user._id });
    if (!silo) return res.status(403).send({ error: "Access denied to this sensor" });

    updates.forEach((update) => (sensor[update] = req.body[update]));
    await sensor.save();
    res.send(sensor);
  } catch (error) {
    res.status(400).send({ error: error.message });
  }
});

// Delete a sensor by ID
router.delete("/:id", auth, async (req, res) => {
  try {
    const sensor = await Sensor.findById(req.params.id);
    if (!sensor) return res.status(404).send();

    const silo = await Silo.findOne({ _id: sensor.silo, user: req.user._id });
    if (!silo) return res.status(403).send({ error: "Access denied to this sensor" });

    await sensor.remove();
    silo.sensors.pull(sensor._id);
    await silo.save();
    res.send({ message: "Sensor deleted successfully" });
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

module.exports = router;
