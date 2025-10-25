require('dotenv').config();
const express = require('express');
const { Kafka } = require('kafkajs');
const { InfluxDB, Point, flux } = require('@influxdata/influxdb-client');
const WebSocket = require('ws');

const kafka = new Kafka({ brokers: [process.env.KAFKA_BROKER] });
const consumer = kafka.consumer({ groupId: 'moisture-group' });
const topic = process.env.KAFKA_TOPIC;

const influx = new InfluxDB({ url: process.env.INFLUX_URL, token: process.env.INFLUX_TOKEN});
const writeApi = influx.getWriteApi(process.env.INFLUX_ORG, process.env.INFLUX_BUCKET, 'ms');
const queryApi = influx.getQueryApi(process.env.INFLUX_ORG);

const app = express();
app.use(express.json());

const port = process.env.PORT || 4000;

const wss = new WebSocket.Server({ noServer: true });
let sockets = new Set();

function broadcast(obj) {
    const m = JSON.stringify(obj);
    sockets.forEach(ws => {
        if(ws.readyState === WebSocket.OPEN) ws.send(m);
    });
}

async function start() {
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: true });

    consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
            try {
                const value = message.value.toString();
                const data = JSON.parse(value);

                const point = new Point('moisture')
                    .tag('sensorId', data.sensorId || 'unknown')
                    .floatField('value', Number(data.moisture))
                    .timestamp(data.timestamp ? new Date(data.timestamp) : Date.now());
                
                writeApi.writePoint(point);
                await writeApi.flush();
                broadcast({ type: 'measurement', data });
            } catch (error) {
                console.error('Error processing message:', error);
            }
        }
    });

    app.get('/api/history', async (req, res) => {
        try {
            const start = req.query.start || '-24h';
            const end = req.query.end || 'now()';

            const fluxQuery = `from(bucket: "${process.env.INFLUX_BUCKET}")
                |> range(start: ${start}, stop: ${end})
                |> filter(fn: (r) => r._measurement == "moisture" and r._field == "value")
                |> sort(columns: ["_time"], desc: false)`;

            const rows = [];
            await queryApi.collectRows(fluxQuery, {
                next(row, tableMeta) {
                    const o = tableMeta.toObject(row);
                    rows.push({ time: o._time, sensorId: o.sensorId, value: o._value });
                }
            })
            return res.json(rows);
        } catch(err) {
            console.error('history query error', err);
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    });

    const server = app.listen(port, () => console.log(`Consumer service listening on ${port}`));

    server.on('upgrade', (request, socket, head) => {
        wss.handleUpgrade(request, socket, head, (ws) => {
            sockets.add(ws);
            ws.on('close', () => sockets.delete(ws));
        });
    });
}

start().catch(err => {
    console.error('consumer start error', err);
    process.exit(1);
});