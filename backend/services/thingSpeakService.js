const axios = require('axios');
const Sensor = require('../models/sensor');
const { processSensorData } = require('./alertService');

/**
 * Serviço de Integração com ThingSpeak
 * 
 * Este serviço é responsável por:
 * - Buscar dados dos sensores da API do ThingSpeak
 * - Sincronizar dados com o banco de dados local
 * - Processar novos dados para alertas
 * - Manter histórico de dados dos sensores
 */

/**
 * Configuração da API do ThingSpeak
 */
const THINGSPEAK_CONFIG = {
    baseURL: 'https://api.thingspeak.com',
    readAPIKey: process.env.THINGSPEAK_READ_API_KEY,
    writeAPIKey: process.env.THINGSPEAK_WRITE_API_KEY,
    channelId: process.env.THINGSPEAK_CHANNEL_ID
};

/**
 * Busca dados mais recentes de um canal do ThingSpeak
 * @param {string} channelId - ID do canal no ThingSpeak
 * @param {string} apiKey - Chave da API de leitura
 * @param {number} results - Número de resultados a buscar (padrão: 100)
 * @returns {Promise<Array>} - Array com os dados do canal
 */
async function fetchChannelData(channelId, apiKey, results = 100) {
    try {
        const response = await axios.get(`${THINGSPEAK_CONFIG.baseURL}/channels/${channelId}/feeds.json`, {
            params: {
                api_key: apiKey,
                results: results
            }
        });

        return {
            success: true,
            channel: response.data.channel,
            feeds: response.data.feeds
        };

    } catch (error) {
        console.error('Erro ao buscar dados do ThingSpeak:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Busca dados de um campo específico do ThingSpeak
 * @param {string} channelId - ID do canal
 * @param {number} fieldNumber - Número do campo (1-8)
 * @param {string} apiKey - Chave da API
 * @param {number} results - Número de resultados
 * @returns {Promise<Array>} - Dados do campo específico
 */
async function fetchFieldData(channelId, fieldNumber, apiKey, results = 100) {
    try {
        const response = await axios.get(`${THINGSPEAK_CONFIG.baseURL}/channels/${channelId}/fields/${fieldNumber}.json`, {
            params: {
                api_key: apiKey,
                results: results
            }
        });

        return {
            success: true,
            feeds: response.data.feeds
        };

    } catch (error) {
        console.error(`Erro ao buscar dados do campo ${fieldNumber}:`, error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Sincroniza dados do ThingSpeak com sensores locais
 * @param {string} sensorId - ID do sensor local
 * @param {string} channelId - ID do canal ThingSpeak
 * @param {number} fieldNumber - Número do campo no ThingSpeak
 * @param {string} apiKey - Chave da API
 * @returns {Promise<object>} - Resultado da sincronização
 */
async function syncSensorData(sensorId, channelId, fieldNumber, apiKey) {
    try {
        // Buscar sensor local
        const sensor = await Sensor.findById(sensorId);
        if (!sensor) {
            throw new Error('Sensor não encontrado');
        }

        // Buscar dados do ThingSpeak
        const thingSpeakData = await fetchFieldData(channelId, fieldNumber, apiKey, 50);
        
        if (!thingSpeakData.success) {
            throw new Error(thingSpeakData.error);
        }

        // Processar e adicionar novos dados
        let newDataCount = 0;
        const processedData = [];

        for (const feed of thingSpeakData.feeds) {
            const fieldValue = feed[`field${fieldNumber}`];
            
            if (fieldValue !== null && fieldValue !== undefined) {
                const timestamp = new Date(feed.created_at);
                const value = parseFloat(fieldValue);

                // Verificar se já existe este timestamp
                const existingData = sensor.data.find(d => 
                    Math.abs(d.timestamp.getTime() - timestamp.getTime()) < 60000 // 1 minuto de tolerância
                );

                if (!existingData) {
                    sensor.data.push({
                        value: value,
                        timestamp: timestamp
                    });
                    
                    processedData.push({
                        value: value,
                        timestamp: timestamp
                    });
                    
                    newDataCount++;

                    // Processar para alertas
                    await processSensorData(sensorId, value);
                }
            }
        }

        // Ordenar dados por timestamp
        sensor.data.sort((a, b) => a.timestamp - b.timestamp);

        // Manter apenas os últimos 1000 registros para performance
        if (sensor.data.length > 1000) {
            sensor.data = sensor.data.slice(-1000);
        }

        await sensor.save();

        return {
            success: true,
            sensorId: sensorId,
            newDataPoints: newDataCount,
            totalDataPoints: sensor.data.length,
            processedData: processedData
        };

    } catch (error) {
        console.error('Erro na sincronização:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Sincroniza todos os sensores configurados
 * @returns {Promise<Array>} - Resultados de todas as sincronizações
 */
async function syncAllSensors() {
    try {
        // Buscar todos os sensores que têm configuração do ThingSpeak
        const sensors = await Sensor.find({
            'thingSpeakConfig.channelId': { $exists: true },
            'thingSpeakConfig.fieldNumber': { $exists: true }
        });

        const results = [];

        for (const sensor of sensors) {
            const config = sensor.thingSpeakConfig;
            const result = await syncSensorData(
                sensor._id,
                config.channelId,
                config.fieldNumber,
                config.apiKey || THINGSPEAK_CONFIG.readAPIKey
            );
            results.push(result);
        }

        return results;

    } catch (error) {
        console.error('Erro ao sincronizar todos os sensores:', error);
        return [];
    }
}

/**
 * Envia dados para o ThingSpeak
 * @param {string} channelId - ID do canal
 * @param {string} writeAPIKey - Chave de escrita
 * @param {object} data - Dados a serem enviados (field1, field2, etc.)
 * @returns {Promise<object>} - Resultado do envio
 */
async function sendDataToThingSpeak(channelId, writeAPIKey, data) {
    try {
        const response = await axios.post(`${THINGSPEAK_CONFIG.baseURL}/update.json`, {
            api_key: writeAPIKey,
            ...data
        });

        return {
            success: true,
            entryId: response.data
        };

    } catch (error) {
        console.error('Erro ao enviar dados para ThingSpeak:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Obtém informações do canal ThingSpeak
 * @param {string} channelId - ID do canal
 * @param {string} apiKey - Chave da API
 * @returns {Promise<object>} - Informações do canal
 */
async function getChannelInfo(channelId, apiKey) {
    try {
        const response = await axios.get(`${THINGSPEAK_CONFIG.baseURL}/channels/${channelId}.json`, {
            params: {
                api_key: apiKey
            }
        });

        return {
            success: true,
            channel: response.data
        };

    } catch (error) {
        console.error('Erro ao buscar informações do canal:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Configura um sensor para sincronizar com ThingSpeak
 * @param {string} sensorId - ID do sensor
 * @param {object} thingSpeakConfig - Configuração do ThingSpeak
 * @returns {Promise<object>} - Resultado da configuração
 */
async function configureSensorThingSpeak(sensorId, thingSpeakConfig) {
    try {
        const sensor = await Sensor.findById(sensorId);
        if (!sensor) {
            throw new Error('Sensor não encontrado');
        }

        // Validar configuração
        const { channelId, fieldNumber, apiKey } = thingSpeakConfig;
        
        if (!channelId || !fieldNumber) {
            throw new Error('channelId e fieldNumber são obrigatórios');
        }

        // Testar conexão com ThingSpeak
        const testResult = await getChannelInfo(channelId, apiKey || THINGSPEAK_CONFIG.readAPIKey);
        
        if (!testResult.success) {
            throw new Error('Não foi possível conectar ao canal ThingSpeak: ' + testResult.error);
        }

        // Salvar configuração
        sensor.thingSpeakConfig = {
            channelId: channelId,
            fieldNumber: fieldNumber,
            apiKey: apiKey,
            lastSync: new Date()
        };

        await sensor.save();

        return {
            success: true,
            message: 'Sensor configurado com sucesso para ThingSpeak',
            channelInfo: testResult.channel
        };

    } catch (error) {
        console.error('Erro ao configurar sensor:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Remove configuração do ThingSpeak de um sensor
 * @param {string} sensorId - ID do sensor
 * @returns {Promise<object>} - Resultado da remoção
 */
async function removeSensorThingSpeakConfig(sensorId) {
    try {
        const sensor = await Sensor.findById(sensorId);
        if (!sensor) {
            throw new Error('Sensor não encontrado');
        }

        sensor.thingSpeakConfig = undefined;
        await sensor.save();

        return {
            success: true,
            message: 'Configuração do ThingSpeak removida com sucesso'
        };

    } catch (error) {
        console.error('Erro ao remover configuração:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

module.exports = {
    fetchChannelData,
    fetchFieldData,
    syncSensorData,
    syncAllSensors,
    sendDataToThingSpeak,
    getChannelInfo,
    configureSensorThingSpeak,
    removeSensorThingSpeakConfig,
    THINGSPEAK_CONFIG
};

