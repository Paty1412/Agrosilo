const Sensor = require("../models/sensor");

class SensorPipelineService {
  constructor(sensorModel) {
    this.sensorModel = sensorModel;
  }

  cleanData(type, data) {
    const value = parseFloat(data.value);
    if (isNaN(value)) return null;

    let status = "ok";
    switch(type) {
      case "temperature":
        if (value < -50 || value > 100) status = "error";
        break;
      case "humidity":
        if (value < 0 || value > 100) status = "error";
        break;
      case "pressure":
        if (value < 900 || value > 1100) status = "error";
        break;
      case "co2":
        if (value < 0 || value > 5000) status = "error";
        break;
    }

    return { value, timestamp: data.timestamp ? new Date(data.timestamp) : new Date(), status };
  }

  async addData(sensorId, data) {
    const sensor = await this.sensorModel.findById(sensorId);
    if (!sensor) throw new Error("Sensor não encontrado");

    const cleaned = this.cleanData(sensor.type, data);
    if (!cleaned) throw new Error("Dados inválidos");

    sensor.data.push(cleaned);
    await sensor.save();

    return cleaned;
  }
}

module.exports = new SensorPipelineService(Sensor);
