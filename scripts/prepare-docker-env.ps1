$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$composeEnv = Join-Path $root '.env'
$appEnv = Join-Path $root '.env.production'

if ((Test-Path $composeEnv) -or (Test-Path $appEnv)) {
  throw 'Refusing to overwrite existing .env or .env.production. Back them up/remove them only if you intentionally want new secrets.'
}

function New-HexSecret([int]$Bytes = 32) {
  $buffer = New-Object byte[] $Bytes
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($buffer) } finally { $rng.Dispose() }
  return ([BitConverter]::ToString($buffer) -replace '-', '').ToLowerInvariant()
}

$dockerExample = Get-Content (Join-Path $root '.env.docker.example') -Raw
$dockerExample = $dockerExample.Replace('REPLACE_WITH_64_HEX_CHARACTERS', (New-HexSecret 32))
Set-Content -Path $composeEnv -Value $dockerExample -NoNewline -Encoding ascii

$appExample = Get-Content (Join-Path $root '.env.production.example') -Raw
foreach ($key in @('AUTH_SECRET','SESSION_SECRET','DOC_ENC_KEY','BACKUP_ENC_KEY','ID_ENC_KEY','ID_HASH_KEY')) {
  $value = New-HexSecret 32
  $appExample = [regex]::Replace($appExample, "(?m)^$key=.*$", "$key=$value")
}
Set-Content -Path $appEnv -Value $appExample -NoNewline -Encoding ascii

Write-Host 'Created .env and .env.production with independent random secrets.' -ForegroundColor Green
Write-Host 'IMPORTANT: Edit APP_URL in .env.production to your real public HTTPS domain before starting ACMS.' -ForegroundColor Yellow
Write-Host 'Do not commit or share these two files.'
