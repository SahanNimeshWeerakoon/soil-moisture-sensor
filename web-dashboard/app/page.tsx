"use client";

import { useCallback, useEffect, useState } from "react";

type MoistureRecord = {
  raw: number;
  receivedAt: string;
};

type MoistureResponse = {
  latest: MoistureRecord | null;
  records: MoistureRecord[];
};

type MoistureStatus = {
  label: string;
  detail: string;
  className: "dry" | "optimum" | "wet" | "waiting";
};

const TOO_WET_MAX = 1699;
const OPTIMUM_MAX = 2599;
const POLL_INTERVAL_MS = 5000;

function getMoistureStatus(value?: number): MoistureStatus {
  if (value === undefined) {
    return {
      label: "Waiting",
      detail: "Waiting for the ESP32 to post a moisture reading.",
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

function formatTime(value?: string) {
  if (!value) {
    return "Never";
  }

  return new Date(value).toLocaleTimeString();
}

export default function Home() {
  const [latestReading, setLatestReading] = useState<MoistureRecord | null>(
    null,
  );
  const [records, setRecords] = useState<MoistureRecord[]>([]);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);

  const moistureStatus = getMoistureStatus(latestReading?.raw);
  const moisturePercent = getMoisturePercent(latestReading?.raw);

  const fetchMoisture = useCallback(async () => {
    setIsFetching(true);

    try {
      const response = await fetch("/api/moisture", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`Moisture API returned ${response.status}`);
      }

      const data = (await response.json()) as MoistureResponse;

      setLatestReading(data.latest);
      setRecords(data.records);
      setLastFetchedAt(new Date().toISOString());
      setError(null);
    } catch (caughtError) {
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : "Could not fetch moisture data.";

      setError(message);
    } finally {
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    void fetchMoisture();

    const intervalId = window.setInterval(fetchMoisture, POLL_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [fetchMoisture]);

  return (
    <main className="monitor-shell">
      <section className="monitor-panel" aria-labelledby="monitor-title">
        <div className="header-row">
          <div>
            <p className="eyebrow">ESP32 cloud monitor</p>
            <h1 id="monitor-title">Soil moisture</h1>
          </div>

          <div className={error ? "status" : "status online"}>
            <span aria-hidden="true" />
            {error ? "API error" : "Polling API"}
          </div>
        </div>

        <div className="reading-grid">
          <div className="reading-card primary">
            <span className="label">Raw soil value</span>
            <strong>{latestReading?.raw ?? "----"}</strong>
            <span className="timestamp">
              {latestReading
                ? `ESP32 posted at ${formatTime(latestReading.receivedAt)}`
                : "No ESP32 records cached yet"}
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
            disabled={isFetching}
            onClick={fetchMoisture}
            type="button"
          >
            {isFetching ? "Refreshing..." : "Refresh now"}
          </button>

          <span className="poll-note">
            Fetches cached records every {POLL_INTERVAL_MS / 1000} seconds.
            Last fetch: {formatTime(lastFetchedAt ?? undefined)}
          </span>
        </div>

        {error && <p className="message error">{error}</p>}

        <section className="serial-log" aria-label="Cached readings">
          <div className="log-header">
            <h2>Latest cached records</h2>
            <span>{records.length} / 10 records</span>
          </div>

          <pre>
            {records.length > 0
              ? records
                  .map(
                    (record) =>
                      `${formatTime(record.receivedAt)}  Raw soil value: ${record.raw}`,
                  )
                  .join("\n")
              : "Waiting for ESP32 POST requests to /api/moisture."}
          </pre>
        </section>
      </section>
    </main>
  );
}
