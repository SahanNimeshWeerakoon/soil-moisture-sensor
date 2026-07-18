#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

#if __has_include("secrets.h")
#include "secrets.h"
#endif

constexpr int SOIL_SENSOR_PIN = 34;
constexpr unsigned long POST_INTERVAL_MS = 5000;

#ifndef WIFI_SSID
#define WIFI_SSID "YOUR_WIFI_NAME"
#endif

#ifndef WIFI_PASSWORD
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#endif

#ifndef VERCEL_PROTECTION_BYPASS
#define VERCEL_PROTECTION_BYPASS ""
#endif

const char *MOISTURE_API_URL =
    "https://soil-moisture-sensor.vercel.app/api/moisture";

unsigned long lastPostTime = 0;

void connectToWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("Connected. ESP32 IP address: ");
  Serial.println(WiFi.localIP());
}

void postMoistureValue(int rawValue) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi disconnected. Reconnecting...");
    connectToWiFi();
  }

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.begin(client, MOISTURE_API_URL);
  http.addHeader("Content-Type", "application/json");

  if (strlen(VERCEL_PROTECTION_BYPASS) > 0) {
    http.addHeader("x-vercel-protection-bypass", VERCEL_PROTECTION_BYPASS);
  }

  String payload = "{\"raw\":";
  payload += rawValue;
  payload += "}";

  int statusCode = http.POST(payload);

  Serial.print("POST /api/moisture status: ");
  Serial.println(statusCode);

  if (statusCode > 0) {
    Serial.print("Response: ");
    Serial.println(http.getString());
  } else {
    Serial.print("POST failed: ");
    Serial.println(http.errorToString(statusCode));
  }

  http.end();
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  connectToWiFi();
}

void loop() {
  int rawValue = analogRead(SOIL_SENSOR_PIN);

  Serial.print("Raw soil value: ");
  Serial.println(rawValue);

  unsigned long currentTime = millis();

  if (currentTime - lastPostTime >= POST_INTERVAL_MS || lastPostTime == 0) {
    postMoistureValue(rawValue);
    lastPostTime = currentTime;
  }

  delay(1000);
}
