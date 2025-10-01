const thingSpeakPipelineService = require("./thingSpeakPipelineService");
const axios = require("axios");

async function syncSensorData(sensorId, channelId, fieldNumber, apiKey) {
    // Buscar dados do ThingSpeak
    const url = `https://api.thingspeak.com/channels/${channelId}/fields/${fieldNumber}.json?api_key=${apiKey}&results=10`;
    const response = await axios.get(url);
    const feeds = response.data.feeds;

    // Extrair apenas valores e timestamps
    const rawDataArray = feeds.map(feed => ({
        value: feed[`field${fieldNumber}`],
        timestamp: feed.created_at
    }));

    // Salvar usando a pipeline de dados
    const sensor = await thingSpeakPipelineService.saveSensorData(sensorId, rawDataArray);

    return {
        success: true,
        savedCount: rawDataArray.length,
        lastSync: sensor.thingSpeakConfig.lastSync
    };
}
