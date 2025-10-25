$headers = @{ "Content-Type" = "application/json" }
while ($true) {
  $moisture = Get-Random -Minimum 0 -Maximum 100
  $timestamp = [int64]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
  Invoke-RestMethod -Uri "http://localhost:3000/api/moisture" `
    -Method POST `
    -Headers $headers `
    -Body "{""sensorId"":""esp32-1"",""moisture"":$moisture,""timestamp"":$timestamp}"
  Write-Host "sent $moisture"
  Start-Sleep -Seconds 2
}