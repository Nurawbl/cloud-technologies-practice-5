param(
  [string]$BaseUrl = 'http://localhost:3000',
  [switch]$OutageMode
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')

function Get-HttpStatus {
  param(
    [string]$Path,
    [string]$Method = 'GET',
    [string]$Body
  )

  $params = @{
    Uri = "$BaseUrl$Path"
    Method = $Method
    TimeoutSec = 15
    UseBasicParsing = $true
  }
  if ($Body) {
    $params.ContentType = 'application/json'
    $params.Body = $Body
  }

  try {
    $response = Invoke-WebRequest @params
    return [int]$response.StatusCode
  }
  catch {
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
      return [int]$_.Exception.Response.StatusCode
    }
    throw
  }
}

$checks = @()
if ($OutageMode) {
  $checks += [pscustomobject]@{ Name = 'GET /health'; Path = '/health'; Expected = 200 }
  $checks += [pscustomobject]@{ Name = 'GET /health/db при недоступной БД'; Path = '/health/db'; Expected = 503 }
}
else {
  foreach ($path in @('/health', '/health/db')) {
    $checks += [pscustomobject]@{ Name = "GET $path"; Path = $path; Expected = 200 }
  }
  foreach ($path in @('/api/auth/me', '/api/files', '/api/files/1', '/api/admin/archive')) {
    $checks += [pscustomobject]@{ Name = "Guest GET $path"; Path = $path; Expected = 401 }
  }
}

$failed = 0
foreach ($check in $checks) {
  $method = if ($check.Method) { $check.Method } else { 'GET' }
  $actual = Get-HttpStatus -Path $check.Path -Method $method -Body $check.Body
  $passed = $actual -eq $check.Expected
  if (-not $passed) { $failed++ }
  $result = if ($passed) { 'PASS' } else { 'FAIL' }
  Write-Output "$result | $($check.Name) | expected=$($check.Expected) | actual=$actual"
}

if ($failed -gt 0) {
  Write-Error "$failed check(s) failed."
}
else {
  Write-Output "All $($checks.Count) check(s) passed."
}
