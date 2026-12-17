# ACMS Stage 23.21 - disk-efficient Windows validation runner
# Run from the extracted project root in Windows PowerShell 5.1+ or PowerShell 7+.
# Generates package-lock.json without installing node_modules, then performs one clean install.
# Does not connect to databases, run migrations, deploy, or modify production.

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Get-Location).Path
$PackageJson = Join-Path $ProjectRoot 'package.json'
if (-not (Test-Path $PackageJson)) {
  throw 'package.json پیدا نشد. ابتدا به پوشه اصلی پروژه بروید.'
}

$NodeVersion = (& node -p "process.versions.node" 2>&1 | Out-String).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Node.js در PATH پیدا نشد.' }
$NodeParts = $NodeVersion.Split('.')
if ([int]$NodeParts[0] -lt 20 -or ([int]$NodeParts[0] -eq 20 -and [int]$NodeParts[1] -lt 9)) {
  throw "Node.js >=20.9.0 لازم است؛ نسخه فعلی: $NodeVersion"
}

$ResultsDir = Join-Path $ProjectRoot 'validation-results-stage23.21'
New-Item -ItemType Directory -Force -Path $ResultsDir | Out-Null
$script:StepResults = New-Object System.Collections.Generic.List[object]

function Invoke-NpmStep {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [switch]$AllowFailure
  )
  $SafeName = ($Name -replace '[^A-Za-z0-9_-]', '_')
  $LogPath = Join-Path $ResultsDir ($SafeName + '.log')
  Write-Host "`n===== $Name =====" -ForegroundColor Cyan
  & npm @Arguments 2>&1 | Tee-Object -FilePath $LogPath
  $ExitCode = $LASTEXITCODE
  $script:StepResults.Add([pscustomobject]@{
    Step = $Name
    ExitCode = $ExitCode
    Log = (Split-Path -Leaf $LogPath)
  })
  if ($ExitCode -ne 0 -and -not $AllowFailure) {
    throw "مرحله '$Name' شکست خورد؛ گزارش: $LogPath"
  }
}

@(
  'ACMS Stage 23.21 disk-efficient local validation',
  "Timestamp: $(Get-Date -Format o)",
  "Node: $NodeVersion",
  "npm: $((& npm -v 2>&1 | Out-String).Trim())",
  "Project: $ProjectRoot",
  'Lockfile generation uses --package-lock-only --ignore-scripts; node_modules is installed only once by npm ci.',
  'No database, migration, deployment, or production action is performed.'
) | Set-Content -Encoding UTF8 (Join-Path $ResultsDir 'environment.txt')

# Resolve dependency metadata and create the lockfile without installing packages or running lifecycle scripts.
Invoke-NpmStep -Name '01-lockfile-only' -Arguments @('install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund')
if (-not (Test-Path (Join-Path $ProjectRoot 'package-lock.json'))) {
  throw 'npm install --package-lock-only موفق گزارش شد اما package-lock.json ساخته نشد.'
}

# Perform exactly one clean dependency installation; postinstall prepares the Face API assets.
Invoke-NpmStep -Name '02-npm-ci' -Arguments @('ci')
Invoke-NpmStep -Name '03-npm-ls' -Arguments @('ls', 'next', 'react', 'react-dom', 'sharp', 'zod', 'postcss') -AllowFailure
Invoke-NpmStep -Name '04-npm-audit' -Arguments @('audit') -AllowFailure
Invoke-NpmStep -Name '05-npm-test' -Arguments @('test') -AllowFailure
Invoke-NpmStep -Name '06-npm-build' -Arguments @('run', 'build') -AllowFailure

$SummaryPath = Join-Path $ResultsDir 'summary.csv'
$script:StepResults | Export-Csv -NoTypeInformation -Encoding UTF8 -Path $SummaryPath
$script:StepResults | Format-Table -AutoSize | Out-Host

$Failures = @($script:StepResults | Where-Object { $_.ExitCode -ne 0 })
if ($Failures.Count -gt 0) {
  Write-Host "اعتبارسنجی کامل نشد. $($Failures.Count) مرحله نیازمند بررسی است. گزارش‌ها: $ResultsDir" -ForegroundColor Yellow
  exit 1
}
Write-Host "تمام مراحل محلی با موفقیت پایان یافتند. گزارش‌ها: $ResultsDir" -ForegroundColor Green
exit 0
