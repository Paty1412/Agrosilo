const User = require('../models/user');
const AlertDispatch = require('../models/alertDispatch');
const { getActiveAlerts } = require('../services/alertService');
const { formatAlertMessage, sendTelegramMessage } = require('../services/telegramService');

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;

async function shouldSendAndStamp(userId, sensorId, level, value, minIntervalMs) {
  const now = new Date();
  const key = { user: userId, sensor: sensorId, level };

  let doc = await AlertDispatch.findOne(key);
  if (!doc) {
    doc = new AlertDispatch({ ...key, lastValue: value, lastSentAt: new Date(0) });
  }

  const elapsed = now - (doc.lastSentAt || 0);

  if (elapsed >= minIntervalMs) {
    // pode enviar, e atualiza
    doc.lastSentAt = now;
    doc.lastValue = value;
    await doc.save();
    return true;
  }

  return false;
}

async function runOnce() {
  if (String(process.env.TELEGRAM_ENABLED).toLowerCase() === 'false') return;

  const minIntervalMs = Number(process.env.TELEGRAM_MIN_INTERVAL_MS || DEFAULT_INTERVAL_MS);

  const users = await User.find({ notificationsEnabled: true });
  for (const user of users) {
    const chatId = user.telegramChatId || process.env.TELEGRAM_CHAT_ID;
    if (!chatId) continue; // sem chat id, pula usuário

    const alerts = await getActiveAlerts(user._id);
    for (const a of alerts) {
      const send = await shouldSendAndStamp(
        user._id, a.sensorId, a.alert.level, a.value, minIntervalMs
      );

      if (!send) continue;

      const html = formatAlertMessage(user, a);
      try {
        await sendTelegramMessage(chatId, html);
        // opcional: console.log(`[Telegram] alerta enviado para ${user.email} (${chatId})`);
      } catch (err) {
        console.error('[Telegram] erro ao enviar mensagem:', err?.response?.data || err.message);
      }
    }
  }
}

let timer = null;

function startAlertNotifierJob() {
  if (String(process.env.TELEGRAM_ENABLED).toLowerCase() === 'false') {
    console.log('[Telegram] desabilitado por TELEGRAM_ENABLED=false');
    return;
  }

  const minIntervalMs = Number(process.env.TELEGRAM_MIN_INTERVAL_MS || DEFAULT_INTERVAL_MS);
  // roda já uma vez ao subir
  runOnce().catch(console.error);

  // agenda
  timer = setInterval(() => runOnce().catch(console.error), minIntervalMs);
  console.log(`[Telegram] Notifier a cada ${minIntervalMs / 1000}s iniciado.`);
}

module.exports = {
  startAlertNotifierJob,
  runOnce
};
