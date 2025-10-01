// js/dashboard.js

let temperatureChart = null;
let humidityChart = null;
let refreshInterval = null;
let silosData = [];
let alertsData = [];
let latestSummaries = {}; // { [siloId]: { sensors: [...] } }

document.addEventListener('DOMContentLoaded', function() {
  if (!requireAuth()) return;
  initializeDashboard();
});

async function initializeDashboard() {
  try {
    setupUserInterface();
    await loadDashboardData();         // carrega silos + summaries + alertas
    await buildOrUpdateCharts();       // monta os gráficos com histórico real
    setupAutoRefresh();                // sincroniza e atualiza periodicamente
    setupEventHandlers();
    showNotification('success', 'Dashboard carregado com sucesso!');
  } catch (error) {
    console.error('Erro ao inicializar dashboard:', error);
    showNotification('error', 'Erro ao carregar dashboard');
  }
}

function setupUserInterface() {
  const user = getCurrentUser();
  document.getElementById('userName').textContent = user.name || 'Usuário';
  document.getElementById('userRole').textContent = user.role === 'admin' ? 'Administrador' : 'Usuário';
  if (isAdmin()) document.getElementById('usersMenuItem').style.display = 'flex';
  updateLastUpdateTime();
}

async function loadDashboardData() {
  await loadSilosAndSummaries();
  await loadAlerts();
  updateStatusCards();     // cards do topo
  updateSilosOverview();   // cards dos silos
  updateRecentAlerts();    // alertas recentes
}

async function loadSilosAndSummaries() {
  try {
    const silos = await authManager.makeRequest('/silos'); // backend deve dar populate dos sensores (ok)
    silosData = silos || [];

    // Para cada silo, buscar o summary (último valor de cada sensor)
    latestSummaries = {};
    for (const silo of silosData) {
      const summary = await authManager.makeRequest(`/sensors/silo/${silo._id}/summary`);
      latestSummaries[silo._id] = summary;

      // Hidratar os sensores do silo com currentValue e status
      if (silo.sensors && silo.sensors.length > 0) {
        for (const sensor of silo.sensors) {
          const found = summary.sensors.find(s => s._id === sensor._id);
          sensor.currentValue = found ? found.lastValue : null;
          sensor.status = found && found.lastValue != null ? Utils.getAlertLevel(sensor.type, found.lastValue) : 'normal';
        }
      }
    }
  } catch (error) {
    console.error('Erro ao carregar silos/summaries:', error);
    silosData = [];
    latestSummaries = {};
  }
}

async function loadAlerts() {
  try {
    const response = await authManager.makeRequest('/alerts');
    alertsData = response.alerts || [];
  } catch (error) {
    console.error('Erro ao carregar alertas:', error);
    alertsData = [];
  }
}

function updateStatusCards() {
  const stats = calculateDashboardStats();
  document.getElementById('avgTemperature').textContent =
    stats.avgTemperature != null ? `${stats.avgTemperature.toFixed(1)}°C` : '--°C';
  document.getElementById('avgHumidity').textContent =
    stats.avgHumidity != null ? `${stats.avgHumidity.toFixed(1)}%` : '--%';
  document.getElementById('activeSilos').textContent = stats.activeSilos;
  document.getElementById('totalSensors').textContent = `${stats.totalSensors} sensores`;
  document.getElementById('activeAlerts').textContent = stats.activeAlerts;
  document.getElementById('alertCount').textContent = stats.activeAlerts;
  document.getElementById('alertCount').style.display = stats.activeAlerts > 0 ? 'block' : 'none';
}

function calculateDashboardStats() {
  let totalTemp = 0, tempCount = 0;
  let totalHumidity = 0, humidityCount = 0;
  let totalSensors = 0;
  let activeAlerts = alertsData.length;

  silosData.forEach(silo => {
    if (!silo.sensors) return;
    totalSensors += silo.sensors.length;

    silo.sensors.forEach(sensor => {
      if (sensor.type === 'temperature' && sensor.currentValue != null) {
        totalTemp += sensor.currentValue; tempCount++;
      }
      if (sensor.type === 'humidity' && sensor.currentValue != null) {
        totalHumidity += sensor.currentValue; humidityCount++;
      }
    });
  });

  return {
    avgTemperature: tempCount ? totalTemp / tempCount : null,
    avgHumidity: humidityCount ? totalHumidity / humidityCount : null,
    activeSilos: silosData.length,
    totalSensors,
    activeAlerts
  };
}

function updateSilosOverview() {
  const silosGrid = document.getElementById('silosGrid');
  if (silosData.length === 0) {
    silosGrid.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-warehouse"></i>
        <h3>Nenhum silo cadastrado</h3>
        <p>Adicione seu primeiro silo para começar o monitoramento</p>
      </div>
    `;
    return;
  }

  silosGrid.innerHTML = '';
  silosData.forEach(silo => {
    const div = document.createElement('div');
    div.className = 'silo-card';

    const hasActiveSensors = silo.sensors && silo.sensors.length > 0;
    const status = hasActiveSensors ? 'online' : 'offline';

    const readingsHTML = (silo.sensors || []).length
      ? silo.sensors.map(sensor => {
          const unit = Utils.getSensorUnit(sensor.type);
          const value = sensor.currentValue != null ? sensor.currentValue : '--';
          const st = sensor.status || 'normal';
          return `
            <div class="sensor-reading">
              <div class="sensor-info">
                <div class="sensor-icon ${sensor.type}">
                  <i class="${Utils.getSensorIcon(sensor.type)}"></i>
                </div>
                <span class="sensor-name">${getSensorDisplayName(sensor.type)}</span>
              </div>
              <div class="sensor-value">
                <span class="value-number">${value}${unit}</span>
                <div class="value-status ${st}"></div>
              </div>
            </div>
          `;
        }).join('')
      : '<div class="empty-state"><p>Nenhum sensor configurado</p></div>';

    div.innerHTML = `
      <div class="silo-header">
        <div class="silo-title">
          <h4>${silo.name}</h4>
          <span class="silo-status ${status}">${status === 'online' ? 'Online' : 'Offline'}</span>
        </div>
        <div class="silo-location">
          <i class="fas fa-map-marker-alt"></i>
          ${silo.location || 'Localização não informada'}
        </div>
      </div>
      <div class="silo-sensors">
        ${readingsHTML}
      </div>
    `;
    silosGrid.appendChild(div);
  });
}

function getSensorDisplayName(type) {
  const names = { temperature: 'Temperatura', humidity: 'Umidade', pressure: 'Pressão', co2: 'CO2' };
  return names[type] || type;
}

function updateRecentAlerts() {
  const alertsList = document.getElementById('recentAlertsList');
  if (alertsData.length === 0) {
    alertsList.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-check-circle"></i>
        <h3>Nenhum alerta ativo</h3>
        <p>Todos os sistemas estão funcionando normalmente</p>
      </div>
    `;
    return;
  }
  const recent = alertsData.slice(0, 5);
  alertsList.innerHTML = recent.map(alert => `
    <div class="alert-item">
      <div class="alert-icon ${alert.alert.level}">
        <i class="fas fa-exclamation-triangle"></i>
      </div>
      <div class="alert-content">
        <h4 class="alert-title">${alert.silo} - ${getSensorDisplayName(alert.sensor)}</h4>
        <p class="alert-description">${alert.alert.message}</p>
      </div>
      <div class="alert-time">
        ${Utils.formatDate(alert.timestamp, { hour: '2-digit', minute: '2-digit' })}
      </div>
    </div>
  `).join('');
}

// ---------- GRÁFICOS (dados reais) ----------

async function buildOrUpdateCharts() {
  // Encontrar um sensor de temperatura e um de umidade (qualquer silo)
  const tempSensorId = findFirstSensorId('temperature');
  const humSensorId  = findFirstSensorId('humidity');

  const tempData = tempSensorId ? await fetchHistory(tempSensorId) : null;
  const humData  = humSensorId  ? await fetchHistory(humSensorId)  : null;

  // Monta labels com base no maior conjunto de pontos disponível
  const labels = (tempData?.points || humData?.points || []).map(p =>
    new Date(p.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  );

  const tempValues = tempData ? tempData.points.map(p => p.v) : [];
  const humValues  = humData  ? humData.points.map(p => p.v)  : [];

  renderOrUpdateLineChart('temperatureChart', 'Temperatura (°C)', labels, tempValues, 'temperature');
  renderOrUpdateLineChart('humidityChart', 'Umidade (%)', labels, humValues, 'humidity');
}

function findFirstSensorId(type) {
  for (const silo of silosData) {
    const summary = latestSummaries[silo._id]?.sensors || [];
    const found = summary.find(s => s.type === type);
    if (found) return found._id;
  }
  return null;
}

async function fetchHistory(sensorId) {
  try {
    return await authManager.makeRequest(`/sensors/${sensorId}/history?limit=200`);
  } catch (e) {
    console.error('Erro ao buscar histórico:', e);
    return null;
  }
}

function renderOrUpdateLineChart(canvasId, label, labels, values, colorKey) {
  const ctx = document.getElementById(canvasId).getContext('2d');
  const color = CHART_CONFIG.colors[colorKey];
  const dataset = {
    label,
    data: values,
    borderColor: color,
    backgroundColor: color + '20',
    tension: 0.4,
    fill: true
  };

  if (canvasId === 'temperatureChart') {
    if (!temperatureChart) {
      temperatureChart = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets: [dataset] },
        options: getChartOptions(label.includes('°C') ? '°C' : '')
      });
    } else {
      temperatureChart.data.labels = labels;
      temperatureChart.data.datasets[0].data = values;
      temperatureChart.update('none');
    }
  } else {
    if (!humidityChart) {
      humidityChart = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets: [dataset] },
        options: getChartOptions(label.includes('%') ? '%' : '')
      });
    } else {
      humidityChart.data.labels = labels;
      humidityChart.data.datasets[0].data = values;
      humidityChart.update('none');
    }
  }
}

function getChartOptions(unit) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: false,
        ticks: { callback: (v) => `${v}${unit}` }
      }
    },
    elements: { point: { radius: 3, hoverRadius: 6 } }
  };
}

// ---------- AUTO-REFRESH ----------

function setupAutoRefresh() {
  // Atualiza a cada X ms (use seu CHART_CONFIG.refreshInterval)
  refreshInterval = setInterval(async () => {
    try {
      // 1) sincroniza do ThingSpeak para o Mongo
      await authManager.makeRequest('/thingspeak/sync-all', { method: 'POST' });

      // 2) recarrega dados (cards e silos)
      await loadDashboardData();

      // 3) atualiza gráficos
      await buildOrUpdateCharts();

      updateLastUpdateTime();
    } catch (error) {
      console.error('Erro na atualização automática:', error);
    }
  }, CHART_CONFIG.refreshInterval);
}

function updateLastUpdateTime() {
  const now = new Date();
  document.getElementById('lastUpdate').textContent =
    now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// ---------- Eventos / UI ----------

function setupEventHandlers() {
  const addSiloForm = document.getElementById('addSiloForm');
  if (addSiloForm) {
    addSiloForm.addEventListener('submit', handleAddSilo);
  }
  window.addEventListener('click', function (event) {
    const modal = document.getElementById('addSiloModal');
    if (event.target === modal) closeAddSiloModal();
  });
}

async function handleAddSilo(event) {
  event.preventDefault();
  const formData = new FormData(event.target);
  const siloData = { name: formData.get('name'), location: formData.get('location') };
  const selectedSensors = Array.from(formData.getAll('sensors'));

  if (selectedSensors.length === 0) {
    showNotification('warning', 'Selecione pelo menos um tipo de sensor');
    return;
  }

  try {
    const silo = await authManager.makeRequest('/silos', {
      method: 'POST',
      body: JSON.stringify(siloData)
    });

    for (const sensorType of selectedSensors) {
      await authManager.makeRequest(`/sensors/${silo._id}`, {
        method: 'POST',
        body: JSON.stringify({ type: sensorType })
      });
    }

    showNotification('success', 'Silo adicionado com sucesso!');
    closeAddSiloModal();
    await loadDashboardData();
    await buildOrUpdateCharts();
  } catch (error) {
    console.error('Erro ao adicionar silo:', error);
    showNotification('error', 'Erro ao adicionar silo');
  }
}

function showAddSiloModal() {
  document.getElementById('addSiloModal').style.display = 'block';
}

function closeAddSiloModal() {
  const modal = document.getElementById('addSiloModal');
  modal.style.display = 'none';
  document.getElementById('addSiloForm').reset();
}

function refreshChart(type) {
  // Força atualização apenas dos gráficos (vai refazer history)
  buildOrUpdateCharts().then(() => {
    showNotification('info', `Gráfico de ${type === 'temperature' ? 'temperatura' : 'umidade'} atualizado`);
  });
}

function showNotification(type, message) {
  const container = document.getElementById('notificationContainer');
  const el = document.createElement('div');
  el.className = `notification ${type}`;
  el.innerHTML = `<div style="display:flex;align-items:center;gap:12px;"><i class="${getNotificationIcon(type)}"></i><span>${message}</span></div>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), NOTIFICATION_CONFIG.duration);
}

function getNotificationIcon(type) {
  const icons = {
    success: 'fas fa-check-circle',
    error: 'fas fa-exclamation-circle',
    warning: 'fas fa-exclamation-triangle',
    info: 'fas fa-info-circle'
  };
  return icons[type] || icons.info;
}

window.addEventListener('beforeunload', function () {
  if (refreshInterval) clearInterval(refreshInterval);
});
