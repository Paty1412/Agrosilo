const Sensor = require("../models/sensor");
const Silo = require("../models/silo");
const User = require("../models/user");
const nodemailer = require("nodemailer");

/**
 * Serviço de Alertas do Agrosilo
 * 
 * Este serviço é responsável por:
 * - Monitorar os dados dos sensores
 * - Verificar se os valores estão dentro dos parâmetros seguros
 * - Enviar alertas por email quando necessário
 * - Gerar notificações para o frontend
 */

// Configuração dos parâmetros técnicos de segurança
const SAFETY_PARAMETERS = {
    humidity: {
        acceptable: 14, // até 14% - recepção aceitável
        safe: 13, // ≤ 13% - armazenamento seguro
        insect_limit: 10, // abaixo de 10% - limita desenvolvimento de insetos
        fungus_risk: 16 // acima de 16% - risco explosivo de fungos
    },
    temperature: {
        slow_fungus: 15, // abaixo de 15°C - crescimento de fungos é lento
        medium_growth_min: 20, // entre 20°C e 30°C - crescimento médio
        medium_growth_max: 30,
        high_risk_min: 40, // entre 40°C e 55°C - crescimento máximo (risco alto)
        high_risk_max: 55
    }
};

// Configuração do transporter de email
const emailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

/**
 * Verifica se um valor de umidade está em situação de alerta
 * @param {number} humidity - Valor da umidade em %
 * @returns {object} - Objeto com informações do alerta
 */
function checkHumidityAlert(humidity) {
    if (humidity > SAFETY_PARAMETERS.humidity.fungus_risk) {
        return {
            level: 'critical',
            message: `Umidade crítica: ${humidity}% - Risco explosivo de fungos (acima de ${SAFETY_PARAMETERS.humidity.fungus_risk}%)`,
            recommendation: 'Ação imediata necessária para reduzir a umidade'
        };
    } else if (humidity > SAFETY_PARAMETERS.humidity.acceptable) {
        return {
            level: 'warning',
            message: `Umidade elevada: ${humidity}% - Acima do nível aceitável (${SAFETY_PARAMETERS.humidity.acceptable}%)`,
            recommendation: 'Monitorar de perto e considerar ações para reduzir a umidade'
        };
    } else if (humidity > SAFETY_PARAMETERS.humidity.safe) {
        return {
            level: 'caution',
            message: `Umidade moderada: ${humidity}% - Acima do nível seguro para armazenamento (${SAFETY_PARAMETERS.humidity.safe}%)`,
            recommendation: 'Manter monitoramento regular'
        };
    }
    return null; // Sem alerta
}

/**
 * Verifica se um valor de temperatura está em situação de alerta
 * @param {number} temperature - Valor da temperatura em °C
 * @returns {object} - Objeto com informações do alerta
 */
function checkTemperatureAlert(temperature) {
    if (temperature >= SAFETY_PARAMETERS.temperature.high_risk_min && 
        temperature <= SAFETY_PARAMETERS.temperature.high_risk_max) {
        return {
            level: 'critical',
            message: `Temperatura crítica: ${temperature}°C - Crescimento máximo de fungos (${SAFETY_PARAMETERS.temperature.high_risk_min}°C - ${SAFETY_PARAMETERS.temperature.high_risk_max}°C)`,
            recommendation: 'Ação imediata necessária para reduzir a temperatura'
        };
    } else if (temperature > SAFETY_PARAMETERS.temperature.high_risk_max) {
        return {
            level: 'critical',
            message: `Temperatura extremamente alta: ${temperature}°C - Acima do limite crítico (${SAFETY_PARAMETERS.temperature.high_risk_max}°C)`,
            recommendation: 'Ação emergencial necessária'
        };
    } else if (temperature >= SAFETY_PARAMETERS.temperature.medium_growth_min && 
               temperature <= SAFETY_PARAMETERS.temperature.medium_growth_max) {
        return {
            level: 'warning',
            message: `Temperatura elevada: ${temperature}°C - Crescimento médio de fungos (${SAFETY_PARAMETERS.temperature.medium_growth_min}°C - ${SAFETY_PARAMETERS.temperature.medium_growth_max}°C)`,
            recommendation: 'Monitorar de perto e considerar ventilação'
        };
    }
    return null; // Sem alerta
}

/**
 * Processa os dados de um sensor e verifica alertas
 * @param {string} sensorId - ID do sensor
 * @param {number} value - Valor lido pelo sensor
 * @returns {Promise<object>} - Resultado do processamento
 */
async function processSensorData(sensorId, value) {
    try {
        const sensor = await Sensor.findById(sensorId).populate({
            path: 'silo',
            populate: {
                path: 'user'
            }
        });

        if (!sensor) {
            throw new Error('Sensor não encontrado');
        }

        let alert = null;

        // Verifica alertas baseado no tipo de sensor
        switch (sensor.type) {
            case 'humidity':
                alert = checkHumidityAlert(value);
                break;
            case 'temperature':
                alert = checkTemperatureAlert(value);
                break;
            default:
                // Para outros tipos de sensores (pressão, CO2), implementar lógica específica se necessário
                break;
        }

        // Se há alerta, enviar notificação
        if (alert) {
            await sendAlert(sensor, alert, value);
        }

        return {
            success: true,
            alert: alert,
            sensor: sensor,
            value: value
        };

    } catch (error) {
        console.error('Erro ao processar dados do sensor:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Envia alerta por email e registra no sistema
 * @param {object} sensor - Objeto do sensor
 * @param {object} alert - Objeto do alerta
 * @param {number} value - Valor que gerou o alerta
 */
async function sendAlert(sensor, alert, value) {
    try {
        const user = sensor.silo.user;
        const silo = sensor.silo;

        // Preparar email
        const emailOptions = {
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: `🚨 Alerta Agrosilo - ${alert.level.toUpperCase()} - Silo: ${silo.name}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <div style="background-color: ${getAlertColor(alert.level)}; color: white; padding: 20px; text-align: center;">
                        <h1>🚨 Alerta Agrosilo</h1>
                        <h2>Nível: ${alert.level.toUpperCase()}</h2>
                    </div>
                    
                    <div style="padding: 20px; background-color: #f9f9f9;">
                        <h3>Detalhes do Alerta:</h3>
                        <p><strong>Silo:</strong> ${silo.name}</p>
                        <p><strong>Sensor:</strong> ${sensor.type} (${sensor._id})</p>
                        <p><strong>Valor Atual:</strong> ${value}${getSensorUnit(sensor.type)}</p>
                        <p><strong>Data/Hora:</strong> ${new Date().toLocaleString('pt-BR')}</p>
                        
                        <div style="background-color: white; padding: 15px; border-left: 4px solid ${getAlertColor(alert.level)}; margin: 15px 0;">
                            <h4>Mensagem:</h4>
                            <p>${alert.message}</p>
                        </div>
                        
                        <div style="background-color: #e8f4fd; padding: 15px; border-radius: 5px;">
                            <h4>Recomendação:</h4>
                            <p>${alert.recommendation}</p>
                        </div>
                    </div>
                    
                    <div style="padding: 20px; text-align: center; background-color: #333; color: white;">
                        <p>Este é um alerta automático do sistema Agrosilo.</p>
                        <p>Acesse o painel para mais detalhes e ações.</p>
                    </div>
                </div>
            `
        };

        // Enviar email
        await emailTransporter.sendMail(emailOptions);
        
        console.log(`Alerta enviado para ${user.email} - Silo: ${silo.name}, Sensor: ${sensor.type}, Valor: ${value}`);

    } catch (error) {
        console.error('Erro ao enviar alerta:', error);
    }
}

/**
 * Retorna a cor correspondente ao nível do alerta
 * @param {string} level - Nível do alerta
 * @returns {string} - Código da cor
 */
function getAlertColor(level) {
    switch (level) {
        case 'critical': return '#dc3545'; // Vermelho
        case 'warning': return '#ffc107';  // Amarelo
        case 'caution': return '#fd7e14';  // Laranja
        default: return '#6c757d';         // Cinza
    }
}

/**
 * Retorna a unidade de medida do sensor
 * @param {string} sensorType - Tipo do sensor
 * @returns {string} - Unidade de medida
 */
function getSensorUnit(sensorType) {
    switch (sensorType) {
        case 'temperature': return '°C';
        case 'humidity': return '%';
        case 'pressure': return ' hPa';
        case 'co2': return ' ppm';
        default: return '';
    }
}

/**
 * Obtém todos os alertas ativos do sistema
 * @param {string} userId - ID do usuário
 * @returns {Promise<Array>} - Lista de alertas
 */
async function getActiveAlerts(userId) {
    try {
        // Buscar todos os silos do usuário
        const silos = await Silo.find({ user: userId }).populate('sensors');
        
        const alerts = [];
        
        for (const silo of silos) {
            for (const sensor of silo.sensors) {
                // Pegar o último valor de cada sensor
                if (sensor.data && sensor.data.length > 0) {
                    const lastReading = sensor.data[sensor.data.length - 1];
                    let alert = null;
                    
                    switch (sensor.type) {
                        case 'humidity':
                            alert = checkHumidityAlert(lastReading.value);
                            break;
                        case 'temperature':
                            alert = checkTemperatureAlert(lastReading.value);
                            break;
                    }
                    
                    if (alert) {
                        alerts.push({
                            silo: silo.name,
                            siloId: silo._id,
                            sensor: sensor.type,
                            sensorId: sensor._id,
                            value: lastReading.value,
                            timestamp: lastReading.timestamp,
                            alert: alert
                        });
                    }
                }
            }
        }
        
        return alerts;
        
    } catch (error) {
        console.error('Erro ao buscar alertas ativos:', error);
        return [];
    }
}

module.exports = {
    processSensorData,
    getActiveAlerts,
    SAFETY_PARAMETERS,
    checkHumidityAlert,
    checkTemperatureAlert
};

