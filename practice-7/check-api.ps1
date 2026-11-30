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
  $checks += [pscustomobject]@{ Name = 'GET /api/files'; Path = '/api/files'; Expected = 200 }
  $checks += [pscustomobject]@{ Name = 'GET /api/files/1'; Path = '/api/files/1'; Expected = 200 }
  $checks += [pscustomobject]@{ Name = 'GET /api/files/999999'; Path = '/api/files/999999'; Expected = 404 }
  $putBody = @{
    name = 'lecture-cloud.pdf'
    contentType = 'application/pdf'
    sizeMb = 2.4
    owner = 'student01'
  } | ConvertTo-Json -Compress
  $checks += [pscustomobject]@{ Name = 'PUT /api/files/1'; Path = '/api/files/1'; Method = 'PUT'; Body = $putBody; Expected = 200 }
  $checks += [pscustomobject]@{ Name = 'POST с отсутствующими полями'; Path = '/api/files'; Method = 'POST'; Body = '{"name":"incomplete.txt"}'; Expected = 400 }
  $checks += [pscustomobject]@{ Name = 'GET /health'; Path = '/health'; Expected = 200 }
  $checks += [pscustomobject]@{ Name = 'GET /health/db'; Path = '/health/db'; Expected = 200 }

  $testBody = @{
    name = "practice7-test-$([guid]::NewGuid().ToString('N').Substring(0, 8)).txt"
    contentType = 'text/plain'
    sizeMb = 0.01
    owner = 'student01'
  } | ConvertTo-Json -Compress
  $checks += [pscustomobject]@{ Name = 'POST корректной записи'; Path = '/api/files'; Method = 'POST'; Body = $testBody; Expected = 201 }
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
