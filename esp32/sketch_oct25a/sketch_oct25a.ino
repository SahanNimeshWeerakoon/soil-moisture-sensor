#include <WiFi.h>
#include <HTTPClient.h>

const char* ssid = "Dialog 4G 080";
const char* password = "LearnSomething101";

const char* saveUrl = "http://192.168.8.150:3000/api/moisture";
#define soil_moisture_pin 34

void setup()  {
  Serial.begin(9600);
  WiFi.begin(ssid, password);
  Serial.println("Connecting to WiFi");

  while (WiFi.status() != WL_CONNECTED) {
    delay(2000);
    Serial.print(".");
  }
  Serial.println("\n Connected to WiFi!");
}

void loop() {
  int sensorValue = analogRead(soil_moisture_pin);
  Serial.println(sensorValue);

  if(WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(saveUrl);
    http.addHeader("Content-Type", "application/json");

    String jsonPayload = "{\"moisture\": " + String(sensorValue) + "}";
    int httpResponseCode = http.POST(jsonPayload);

    if(httpResponseCode > 0) {
      Serial.print("Server Response: ");
      Serial.println(httpResponseCode);
    } else {
      Serial.print("Error: ");
      Serial.println(httpResponseCode);
    }

    http.end();
  } else {
    Serial.println("WiFi not connected");
  }

  delay(1000);
}