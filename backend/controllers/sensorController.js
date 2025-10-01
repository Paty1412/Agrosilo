const sensorPipelineService = require("../services/sensorPipelineService");

class SensorController {
  async addData(req, res) {
    try {
      const { sensorId, value, timestamp } = req.body;
      const savedData = await sensorPipelineService.addSensorData(sensorId, { value, timestamp });
      res.status(201).json({ message: "Dado salvo com sucesso", data: savedData });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
}

module.exports = new SensorController();
