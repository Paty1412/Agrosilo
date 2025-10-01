/**
 * analysis.js
 * Gerencia a página de análise de dados históricos do Agrosilo.
 * 
 * Funcionalidades:
 * - Carregar silos para seleção
 * - Buscar dados históricos de sensores
 * - Renderizar gráficos interativos com Chart.js
 * - Gerar relatórios PDF
 */

// Variáveis globais
let sensorChart = null;

// Inicialização da página
document.addEventListener("DOMContentLoaded", function() {
    // Verificar autenticação
    if (!requireAuth()) {
        return;
    }

    initializeAnalysisPage();
});

/**
 * Inicializa a página de análise
 */
async function initializeAnalysisPage() {
    setupUserInterface();
    await loadSilosForAnalysis();
    setupEventHandlers();
    showChartEmptyState();
}

/**
 * Configura a interface do usuário (header, user info)
 */
function setupUserInterface() {
    const user = getCurrentUser();
    document.getElementById("userName").textContent = user.name || "Usuário";
    document.getElementById("userRole").textContent = user.role === "admin" ? "Administrador" : "Usuário";
    if (isAdmin()) {
        document.getElementById("usersMenuItem").style.display = "flex";
    }
}

/**
 * Carrega os silos para o filtro de análise
 */
async function loadSilosForAnalysis() {
    try {
        const silos = await authManager.makeRequest("/silos");
        const siloSelect = document.getElementById("siloSelect");
        siloSelect.innerHTML = "<option value=\"\">Selecione um Silo</option>";
        silos.forEach(silo => {
            const option = document.createElement("option");
            option.value = silo._id;
            option.textContent = silo.name;
            siloSelect.appendChild(option);
        });
    } catch (error) {
        console.error("Erro ao carregar silos para análise:", error);
        showNotification("error", "Erro ao carregar silos para análise.");
    }
}

/**
 * Busca dados históricos e renderiza o gráfico
 */
async function loadChartData() {
    const siloId = document.getElementById("siloSelect").value;
    const sensorType = document.getElementById("sensorTypeSelect").value;
    const dateRange = document.getElementById("dateRangeSelect").value;

    if (!siloId) {
        showNotification("warning", "Por favor, selecione um silo.");
        return;
    }

    try {
        showNotification("info", "Carregando dados...");
        const data = await authManager.makeRequest(`/sensors/history/${siloId}/${sensorType}?range=${dateRange}`);
        
        if (data.length === 0) {
            showNotification("info", "Nenhum dado encontrado para o período selecionado.");
            showChartEmptyState();
            return;
        }

        hideChartEmptyState();
        renderChart(data, sensorType);
        showNotification("success", "Dados carregados com sucesso!");

    } catch (error) {
        console.error("Erro ao carregar dados do sensor:", error);
        showNotification("error", "Erro ao carregar dados do sensor.");
        showChartEmptyState();
    }
}

/**
 * Renderiza o gráfico usando Chart.js
 */
function renderChart(data, sensorType) {
    const ctx = document.getElementById("sensorChart").getContext("2d");

    if (sensorChart) {
        sensorChart.destroy(); // Destruir gráfico existente antes de criar um novo
    }

    const labels = data.map(item => Utils.formatDate(item.timestamp, { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" }));
    const values = data.map(item => item.value);

    const sensorConfig = Utils.getSensorConfig(sensorType);

    sensorChart = new Chart(ctx, {
        type: "line",
        data: {
            labels: labels,
            datasets: [{
                label: `${sensorConfig.displayName} (${sensorConfig.unit})`,
                data: values,
                borderColor: sensorConfig.color,
                backgroundColor: sensorConfig.color.replace("rgb", "rgba").replace(")", ", 0.2)"),
                borderWidth: 2,
                pointRadius: 3,
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    title: {
                        display: true,
                        text: "Data/Hora"
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: `${sensorConfig.displayName} (${sensorConfig.unit})`
                    }
                }
            },
            plugins: {
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${context.raw}`;
                        }
                    }
                }
            }
        }
    });
}

/**
 * Gera um relatório PDF
 */
async function generateReport() {
    const siloId = document.getElementById("siloSelect").value;
    const sensorType = document.getElementById("sensorTypeSelect").value;
    const dateRange = document.getElementById("dateRangeSelect").value;

    if (!siloId) {
        showNotification("warning", "Por favor, selecione um silo para gerar o relatório.");
        return;
    }

    try {
        showNotification("info", "Gerando relatório PDF...");
        // A rota de relatório no backend deve retornar o PDF como um blob ou link
        const response = await authManager.makeRequest(`/reports/generate?siloId=${siloId}&sensorType=${sensorType}&range=${dateRange}`, {
            method: "GET",
            responseType: "blob" // Importante para receber o PDF
        });

        // Cria um URL para o blob e abre em uma nova aba
        const fileURL = URL.createObjectURL(response);
        window.open(fileURL);
        showNotification("success", "Relatório PDF gerado com sucesso!");

    } catch (error) {
        console.error("Erro ao gerar relatório:", error);
        showNotification("error", "Erro ao gerar relatório PDF.");
    }
}

/**
 * Mostra o estado vazio do gráfico
 */
function showChartEmptyState() {
    document.getElementById("sensorChart").style.display = "none";
    document.getElementById("chartEmptyState").style.display = "flex";
}

/**
 * Esconde o estado vazio do gráfico
 */
function hideChartEmptyState() {
    document.getElementById("sensorChart").style.display = "block";
    document.getElementById("chartEmptyState").style.display = "none";
}

/**
 * Configura manipuladores de eventos
 */
function setupEventHandlers() {
    // Nenhum manipulador de evento adicional necessário aqui, pois o botão "Gerar Gráfico" já chama loadChartData()
}

// Funções de notificação (podem ser movidas para utils.js se já não estiverem lá)
function showNotification(type, message) {
    const container = document.getElementById("notificationContainer");
    const notification = document.createElement("div");
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <div style="display: flex; align-items: center; gap: 12px;">
            <i class="${getNotificationIcon(type)}"></i>
            <span>${message}</span>
        </div>
    `;
    container.appendChild(notification);
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, NOTIFICATION_CONFIG.duration);
}

function getNotificationIcon(type) {
    const icons = {
        success: "fas fa-check-circle",
        error: "fas fa-exclamation-circle",
        warning: "fas fa-exclamation-triangle",
        info: "fas fa-info-circle"
    };
    return icons[type] || icons.info;
}


