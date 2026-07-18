#include <Arduino.h>

constexpr int SOIL_SENSOR_PIN = 34;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  int rawValue = analogRead(SOIL_SENSOR_PIN);

  Serial.print("Raw soil value: ");
  Serial.println(rawValue);

  delay(1000);
}
