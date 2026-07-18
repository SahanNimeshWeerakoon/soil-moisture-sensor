import { NextResponse } from "next/server";

type MoistureRecord = {
  raw: number;
  receivedAt: string;
};

type MoistureStore = {
  records: MoistureRecord[];
};

const globalForMoisture = globalThis as typeof globalThis & {
  moistureStore?: MoistureStore;
};

const store =
  globalForMoisture.moistureStore ??
  (globalForMoisture.moistureStore = {
    records: [],
  });

export const dynamic = "force-dynamic";

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET() {
  return jsonResponse({
    latest: store.records[0] ?? null,
    records: store.records,
  });
}

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const raw =
    typeof payload === "object" &&
    payload !== null &&
    "raw" in payload &&
    typeof payload.raw === "number"
      ? payload.raw
      : null;

  if (raw === null || !Number.isFinite(raw) || raw < 0 || raw > 4095) {
    return jsonResponse({ error: "raw must be a number from 0 to 4095" }, 400);
  }

  const record: MoistureRecord = {
    raw: Math.round(raw),
    receivedAt: new Date().toISOString(),
  };

  store.records = [record, ...store.records].slice(0, 10);

  return jsonResponse({
    ok: true,
    latest: record,
    records: store.records,
  });
}
