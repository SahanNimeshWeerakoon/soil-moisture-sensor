"use client";

import { useCallback, useMemo, useRef, useState } from "react";

type SerialPortLike = {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
};

type SerialNavigator = Navigator & {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
};

type Reading = {
  value: number;
  line: string;
  receivedAt: string;
};

type MoistureStatus = {
  label: string;
  detail: string;
  className: "dry" | "optimum" | "wet" | "waiting";
};

const BAUD_RATE = 115200;
const MAX_LOG_LINES = 30;
const TOO_WET_MAX = 1699;
const OPTIMUM_MAX = 2599;

function getMoistureStatus(value?: number): MoistureStatus {
  if (value === undefined) {
    return {
      label: "Waiting",
      detail: "Connect the ESP32 to classify the soil moisture.",
      className: "waiting",
    };
  }

  if (value <= TOO_WET_MAX) {
    return {
      label: "Too much water",
      detail: `Raw ${value} is very wet for Scotch Bonnet soil.`,
      className: "wet",
    };
  }

  if (value <= OPTIMUM_MAX) {
    return {
      label: "Optimum",
      detail: `Raw ${value} is in the target moisture range.`,
      className: "optimum",
    };
  }

  return {
    label: "Needs water",
    detail: `Raw ${value} is dry. Water the plant soon.`,
    className: "dry",
  };
}

function getMoisturePercent(value?: number) {
  if (value === undefined) {
    return 0;
  }

  const dryValue = 3400;
  const waterValue = 1260;
  const percentage = ((dryValue - value) / (dryValue - waterValue)) * 100;

  return Math.max(0, Math.min(100, Math.round(percentage)));
}

export default function Home() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [latestReading, setLatestReading] = useState<Reading | null>(null);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const keepReadingRef = useRef(false);

  const supportsSerial = useMemo(() => {
    if (typeof navigator === "undefined") {
      return false;
    }

    return Boolean((navigator as SerialNavigator).serial);
  }, []);
  const moistureStatus = getMoistureStatus(latestReading?.value);
  const moisturePercent = getMoisturePercent(latestReading?.value);

  const appendLine = useCallback((line: string) => {
    const trimmedLine = line.trim();

    if (!trimmedLine) {
      return;
    }

    setLogLines((currentLines) =>
      [trimmedLine, ...currentLines].slice(0, MAX_LOG_LINES),
    );

    const match = trimmedLine.match(/Raw soil value:\s*(\d+)/i);

    if (match) {
      setLatestReading({
        value: Number(match[1]),
        line: trimmedLine,
        receivedAt: new Date().toLocaleTimeString(),
      });
    }
  }, []);

  const disconnect = useCallback(async () => {
    keepReadingRef.current = false;

    try {
      await readerRef.current?.cancel();
    } catch {
      // The reader may already be closed by the browser or unplugged device.
    } finally {
      readerRef.current?.releaseLock();
      readerRef.current = null;
    }

    try {
      await portRef.current?.close();
    } catch {
      // Closing an already-disconnected port can throw in some browsers.
    } finally {
      portRef.current = null;
      setIsConnected(false);
    }
  }, []);

  const connect = useCallback(async () => {
    const serial = (navigator as SerialNavigator).serial;

    if (!serial) {
      setError("Web Serial is not available. Use Chrome or Edge on localhost.");
      return;
    }

    setIsConnecting(true);
    setError(null);
    setLogLines([]);
    setLatestReading(null);

    try {
      const port = await serial.requestPort();
      await port.open({ baudRate: BAUD_RATE });

      portRef.current = port;
      keepReadingRef.current = true;
      setIsConnected(true);

      const decoder = new TextDecoder();
      let pendingText = "";

      while (port.readable && keepReadingRef.current) {
        const reader = port.readable.getReader();
        readerRef.current = reader;

        try {
          while (keepReadingRef.current) {
            const { value, done } = await reader.read();

            if (done) {
              break;
            }

            pendingText += decoder.decode(value, { stream: true });
            const lines = pendingText.split(/\r?\n/);
            pendingText = lines.pop() ?? "";
            lines.forEach(appendLine);
          }
        } finally {
          reader.releaseLock();
          readerRef.current = null;
        }
      }
    } catch (caughtError) {
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : "Could not open the serial port.";

      if (keepReadingRef.current) {
        setError(message);
      }

      await disconnect();
    } finally {
      setIsConnecting(false);
    }
  }, [appendLine, disconnect]);

  return (
    <main className="monitor-shell">
      <section className="monitor-panel" aria-labelledby="monitor-title">
        <div className="header-row">
          <div>
            <p className="eyebrow">ESP32 serial monitor</p>
            <h1 id="monitor-title">Soil moisture</h1>
          </div>

          <div className={isConnected ? "status online" : "status"}>
            <span aria-hidden="true" />
            {isConnected ? "Connected" : "Disconnected"}
          </div>
        </div>

        <div className="reading-grid">
          <div className="reading-card primary">
            <span className="label">Raw soil value</span>
            <strong>{latestReading?.value ?? "----"}</strong>
            <span className="timestamp">
              {latestReading
                ? `Updated ${latestReading.receivedAt}`
              : "Waiting for ESP32 data"}
            </span>
          </div>

          <div className={`reading-card moisture-card ${moistureStatus.className}`}>
            <span className="label">Scotch Bonnet status</span>
            <div
              className={`moisture-indicator ${moistureStatus.className}`}
              aria-label={moistureStatus.label}
            >
              <span>{moisturePercent}%</span>
            </div>
            <strong>{moistureStatus.label}</strong>
            <span className="timestamp">{moistureStatus.detail}</span>
          </div>
        </div>

        <div className="threshold-row" aria-label="Moisture thresholds">
          <div>
            <span className="threshold-dot wet" />
            Too much water: 1260-1699
          </div>
          <div>
            <span className="threshold-dot optimum" />
            Optimum: 1700-2599
          </div>
          <div>
            <span className="threshold-dot dry" />
            Needs water: 2600+
          </div>
        </div>

        <div className="actions">
          <button
            className="primary-button"
            disabled={isConnecting || !supportsSerial || isConnected}
            onClick={connect}
            type="button"
          >
            {isConnecting ? "Connecting..." : "Connect ESP32"}
          </button>

          <button
            className="secondary-button"
            disabled={!isConnected}
            onClick={disconnect}
            type="button"
          >
            Disconnect
          </button>
        </div>

        {!supportsSerial && (
          <p className="message error">
            Web Serial requires Chrome or Edge. Run this app on localhost and
            open it from that browser.
          </p>
        )}

        {error && <p className="message error">{error}</p>}

        <section className="serial-log" aria-label="Serial output">
          <div className="log-header">
            <h2>Serial output</h2>
            <span>{logLines.length} lines</span>
          </div>

          <pre>
            {logLines.length > 0
              ? logLines.join("\n")
              : "Click Connect ESP32, choose the ESP32 COM port, then watch for Raw soil value: NNNN."}
          </pre>
        </section>
      </section>
    </main>
  );
}
