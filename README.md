# 📡 IoT Sensor Pipeline

![Node.js](https://img.shields.io/badge/Node.js-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

---

## **Descrição**

Este projeto implementa uma **pipeline de dados para sensores IoT**, automatizando a **extração, transformação e armazenamento** das informações coletadas por dispositivos de sensores.  

A solução aplica os **princípios do SOLID** e garante **validação e limpeza de dados** antes do armazenamento no **MongoDB**.  

O sistema integra dados recebidos diretamente dos sensores IoT ou sincronizados de canais **ThingSpeak**, tornando-os disponíveis para dashboards, alertas e relatórios.

---

## **Funcionalidades**

- Recebimento de dados IoT e armazenamento no MongoDB.
- Sincronização automática de sensores configurados no ThingSpeak.
- Validação e limpeza de dados antes do armazenamento.
- Histórico de leituras e resumo de sensores por silo.
- Aplicação de princípios **SOLID** para modularidade e manutenção.
- Suporte a dashboards e alertas em **tempo real**.

---

## **Arquitetura**

Sensor IoT / ThingSpeak → Node.js API → Pipeline → MongoDB


**Serviços principais:**
- `sensorPipelineService`: valida, limpa e salva dados IoT.
- `thingSpeakPipelineService`: sincroniza e transforma dados do ThingSpeak.

---

## **Tecnologias**

- Node.js / Express
- MongoDB (Atlas ou Local)
- Axios (para integração com ThingSpeak)
- JSON Web Tokens (JWT) para autenticação
- Node-cron (para jobs periódicos, ex: alertas Telegram)

---

## **Instalação e Configuração**

1. Clone o repositório:

```bash
git clone https://github.com/seu-usuario/iot-sensor-pipeline.git
cd iot-sensor-pipeline
```
2. Clone o repositório:
Instale as dependências:
```bash

npm install
```

3. Crie um arquivo .env na raiz com as variáveis de ambiente:

PORT=4000
MONGODB_URI=<sua_uri_mongodb>
JWT_SECRET=<seu_token_secreto>


4. Inicie o servidor:

```bash

npm run dev
```
O servidor estará disponível em: http://localhost:4000

---

## **Rotas Principais**
| Endpoint                            | Método | Função                                  |
| ----------------------------------- | ------ | --------------------------------------- |
| `/api/sensors/data/:id`             | POST   | Recebe dados do sensor IoT              |
| `/api/thingspeak/sync/:sensorId`    | POST   | Sincroniza dados do ThingSpeak          |
| `/api/sensors/:sensorId/history`    | GET    | Retorna histórico de leituras do sensor |
| `/api/sensors/silo/:siloId/summary` | GET    | Resumo das últimas leituras por silo    |

---

## **Testes da Pipeline**

Simulação de dados IoT:
```bash

POST /api/sensors/data/:id
{
  "value": 25.6,
  "timestamp": "2025-10-01T10:00:00Z"
}
```

Sincronização de dados ThingSpeak:

```bash
POST /api/thingspeak/sync/:sensorId
```


Visualização de histórico e resumo:

```bash
GET /api/sensors/:sensorId/history
GET /api/sensors/silo/:siloId/summary
```


Exemplo de script de teste: testPipeline.js envia dados simulados e exibe histórico no console.
