require('dotenv').config();
const express = require('express');
const { Kafka } = require('kafkajs');

const app = express();
app.use(express.json());
const port = process.env.PORT || 3000;

const kafka = new Kafka({ brokers: [process.env.KAFKA_BROKER || 'localhost:29092'] });
const topic = process.env.KAFKA_TOPIC || 'moisture_data';
const producer = kafka.producer();

async function startProducer() {
    await producer.connect();
    console.log('Kafka Producer connected');

    app.post('/api/moisture', async (req, res) => {
        try {
            const payload = req.body;
            console.log('Received payload:', payload);
            if(typeof payload.moisture !== 'number') {
                return res.status(400).json({ error: 'Invalid payload, "moisture" must be a number' });
            }

            const message = { value: JSON.stringify({...payload, receivedAt: Date.now()}) };

            await producer.send({ topic, messages: [message] });
            return res.status(200).json({ status: 'Message sent to Kafka' });
        } catch(err) {
            console.error(err);
            return res.status(500).json({ error: err.message });
        }
    });

    app.listen(port, () => {
        console.log(`Producer service running on port ${port}`);
    });
}

startProducer().catch(err => {
    console.error('Failed to start producer service:', err);
    process.exit(1);
});