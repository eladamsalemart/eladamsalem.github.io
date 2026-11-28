# Opens the Lab (the development platform) as its own window, like the Desk, and makes sure the bridge to the lead
# session is running first (it starts it hidden if it is not). The desktop shortcut "Open Studio Lab" runs this.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$up = $false
try { $up = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:8799/status).StatusCode -eq 200 } catch {}
if (-not $up) {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { $node = "$env:USERPROFILE\tools\node\node.exe" }
  Start-Process -FilePath $node -ArgumentList 'bridge.mjs' -WorkingDirectory $here -WindowStyle Hidden
}
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
Start-Process -FilePath $chrome -ArgumentList '--app=https://eladamsalem.com/open-studio-desk/dev/'
