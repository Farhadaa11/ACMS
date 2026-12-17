# ACMS Stage 23.23 - PostgreSQL STAGING validation runner (Windows PowerShell 5.1+ / PowerShell 7+).
# Works ONLY against a disposable, EMPTY PostgreSQL database. It never prints the connection string.
# Two phases so the generated baseline SQL is always reviewed by a human before it is applied:
#   Phase 1:  .\scripts\validate-db-staging.ps1                    -> validates schema, creates baseline SQL, then STOPS for review
#   Phase 2:  .\scripts\validate-db-staging.ps1 -ReviewedBaseline  -> preflight, migrate deploy, status, structure check, orphan check
# Prerequisite: npm ci already done, and in THIS PowerShell session:  $env:DATABASE_URL = '<disposable postgres url>'
param(
  [switch]$ReviewedBaseline,
  [switch]$AllowRemoteDisposable   # permit a non-loopback host, only if the database name contains staging/test/disposable/tmp
)
$ErrorActionPreference = 'Stop'
$Root = (Get-Location).Path
if (-not (Test-Path (Join-Path $Root 'package.json'))) { throw 'Run from the project root (package.json not found).' }
if (-not (Test-Path (Join-Path $Root 'node_modules\.bin\prisma.cmd'))) { throw 'Prisma CLI missing. Run npm ci first.' }

# ---- safety gates -------------------------------------------------------------------------
foreach ($name in 'NODE_ENV','ACMS_ENVIRONMENT','APP_ENV') {
  $v = [Environment]::GetEnvironmentVariable($name)
  if ($v -and $v.ToLower() -eq 'production') { throw "$name=production. This runner is for disposable staging databases only." }
}
$Url = $env:DATABASE_URL
if (-not $Url -or $Url -notmatch '^postgres(ql)?://') { throw 'Set $env:DATABASE_URL to a PostgreSQL URL in this session (it is never printed).' }
$u = [System.Uri]$Url
$DbName = $u.AbsolutePath.TrimStart('/')
$IsLoopback = @('localhost','127.0.0.1','::1','[::1]') -contains $u.Host
$LooksDisposable = $DbName -match '(staging|test|disposable|tmp)'
if (-not $IsLoopback) {
  if (-not $AllowRemoteDisposable) { throw "Remote host '$($u.Host)' refused. Use a local disposable PostgreSQL, or pass -AllowRemoteDisposable for a dedicated staging database." }
  if (-not $LooksDisposable) { throw "Database name '$DbName' must contain staging/test/disposable/tmp for a remote target." }
}
if (-not $LooksDisposable) { Write-Host "WARNING: database name '$DbName' does not look disposable. Continue only if it is EMPTY and dedicated to testing." -ForegroundColor Yellow }
Write-Host "Target: $($u.Host):$($u.Port)/$DbName (credentials hidden)" -ForegroundColor Cyan

$Out = Join-Path $Root 'validation-results-db-stage23.23'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Results = New-Object System.Collections.Generic.List[object]

function Invoke-Step([string]$Name, [scriptblock]$Body, [switch]$AllowFailure) {
  $log = Join-Path $Out (($Name -replace '[^A-Za-z0-9_-]','_') + '.log')
  Write-Host "`n===== $Name =====" -ForegroundColor Cyan
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $prevEap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'   # PS 5.1: native stderr (npm warnings) must not become terminating errors
  & $Body 2>&1 | ForEach-Object { $_.ToString() -replace 'postgres(ql)?://[^\s"'']+','postgresql://***' } | Tee-Object -FilePath $log
  $code = $LASTEXITCODE; $ErrorActionPreference = $prevEap; $sw.Stop()
  $Results.Add([pscustomobject]@{ Step = $Name; ExitCode = $code; Seconds = [math]::Round($sw.Elapsed.TotalSeconds,1); Log = (Split-Path -Leaf $log) })
  if ($code -ne 0 -and -not $AllowFailure) { $Results | Format-Table -AutoSize | Out-Host; throw "Step '$Name' failed (exit $code). See $log" }
}

$MigrationsDir = Join-Path $Root 'prisma\migrations'
Invoke-Step '01-prisma-validate' { npm run db:validate:pg }

if (-not (Test-Path $MigrationsDir)) {
  if ($ReviewedBaseline) { throw 'No prisma\migrations exists. Run Phase 1 first (without -ReviewedBaseline) and review the SQL.' }
  Invoke-Step '02-create-baseline' {
    $env:ACMS_ALLOW_CREATE_PG_BASELINE = '1'; $env:ACMS_PG_BASELINE_TARGET = 'disposable'
    try { npm run db:baseline:pg } finally { Remove-Item Env:ACMS_ALLOW_CREATE_PG_BASELINE,Env:ACMS_PG_BASELINE_TARGET -ErrorAction SilentlyContinue }
  }
  $Results | Format-Table -AutoSize | Out-Host
  Write-Host "`nPHASE 1 DONE. Baseline SQL written under prisma\migrations\. REVIEW IT (tables, FKs, indexes, no DROP). Then run again with -ReviewedBaseline." -ForegroundColor Yellow
  $Results | Export-Csv -NoTypeInformation -Encoding UTF8 (Join-Path $Out 'summary-phase1.csv')
  exit 0
}
if (-not $ReviewedBaseline) { throw 'prisma\migrations already exists. Review it, then run with -ReviewedBaseline to apply it.' }

Invoke-Step '03-preflight'        { npm run db:preflight:pg }
Invoke-Step '04-migrate-deploy'   { npm run db:migrate:pg }
Invoke-Step '05-migrate-status'   { npm run db:status:pg }
Invoke-Step '06-check-structure'  { node scripts/check-pg-structure.mjs } -AllowFailure
Invoke-Step '07-check-orphans'    { node scripts/check-orphans.mjs } -AllowFailure

$Results | Format-Table -AutoSize | Out-Host
$Results | Export-Csv -NoTypeInformation -Encoding UTF8 (Join-Path $Out 'summary-phase2.csv')
$bad = @($Results | Where-Object { $_.ExitCode -ne 0 })
if ($bad.Count) { Write-Host "`n$($bad.Count) step(s) FAILED - NOT ready. Send the logs in $Out (no secrets are written)." -ForegroundColor Red; exit 1 }
Write-Host "`nAll DB staging steps PASSED on this disposable database. Next: data copy, ClamAV, concurrency, backup/restore (see docs)." -ForegroundColor Green
exit 0
