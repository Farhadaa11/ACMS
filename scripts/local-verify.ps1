<#
  ACMS — اجرای یک‌جای بررسی‌های محلی روی Windows (فقط آزمایشی؛ هرگز دیتابیس عملیاتی را لمس نمی‌کند).
  اجرا از ریشه‌ی پروژه:   powershell -ExecutionPolicy Bypass -File scripts\local-verify.ps1
  گزینه‌ها:  -SkipDocker  (فقط بررسی‌های بدون دیتابیس)   -SkipBuild  (بدون next build)
  خروجی: verify-report.txt (نتیجه‌ی هر مرحله) و verify-logs\*.log (خروجی کامل هر مرحله)
  دیتابیس: فقط compose.stage34-payment-test.yaml (PostgreSQL موقت، 127.0.0.1:55432، بدون volume).
#>
param([switch]$SkipDocker,[switch]$SkipBuild)
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force verify-logs | Out-Null
$report = @(); $script:i = 0
function Step([string]$name,[scriptblock]$cmd){
  $script:i++; $log = "verify-logs\{0:D2}-{1}.log" -f $script:i, ($name -replace '[^\w]+','_')
  Write-Host "`n=== [$script:i] $name" -ForegroundColor Cyan
  & $cmd *> $log
  $ok = ($LASTEXITCODE -eq 0)
  $line = "{0} | {1} | {2}" -f ($(if($ok){'PASS'}else{'FAIL'})), $name, $log
  Write-Host $line -ForegroundColor $(if($ok){'Green'}else{'Red'})
  if(-not $ok){ Get-Content $log -Tail 30 }
  $script:report += $line
  return $ok
}
$env:ACMS_DB_PROVIDER = 'postgresql'
$testUrl = 'postgresql://acms_test:acms_local_test_only@127.0.0.1:55432/acms_payment_test?schema=public'

Step 'npm ci'                 { npm ci --no-audit --no-fund } | Out-Null
Step 'prisma generate (pg)'   { node scripts/generate-prisma.mjs --provider=postgresql } | Out-Null
Step 'prisma validate (pg)'   { npx prisma validate --schema prisma/schema.postgres.prisma } | Out-Null
Step 'tsc --noEmit'           { npx tsc --noEmit } | Out-Null
Step 'lint'                   { npm run lint } | Out-Null
Step 'unit tests (npm test)'  { npm test } | Out-Null
Step 'infra tests'            { npm run test:infra } | Out-Null
if(-not $SkipBuild){ Step 'next build' { npm run build } | Out-Null }

if(-not $SkipDocker){
  Step 'docker build builder' { docker build --target builder -t acms-tools . } | Out-Null
  Step 'test DB up'           { docker compose -f compose.stage34-payment-test.yaml up -d --wait } | Out-Null
  $env:DATABASE_URL = $testUrl; $env:DIRECT_URL = $testUrl
  Step 'db push (TEST DB only)' { npx prisma db push --schema prisma/schema.postgres.prisma } | Out-Null
  Step 'apply SQL constraints 001-006 (TEST DB)' {
    $rc = 0
    foreach($f in Get-ChildItem prisma\postgres-constraints\*.sql | Sort-Object Name){
      Write-Output "--- $($f.Name)"
      Get-Content $f.FullName -Raw | docker exec -i acms-stage34-payment-test-db psql -U acms_test -d acms_payment_test -v ON_ERROR_STOP=1
      if($LASTEXITCODE -ne 0){ $rc = $LASTEXITCODE; break }
    }
    $global:LASTEXITCODE = $rc
  } | Out-Null
  $env:ACMS_RUN_PG_PAYMENT_INTEGRATION = '1'
  Step 'payment integration (PG)' { npm run test:payment:pg } | Out-Null
  Remove-Item Env:ACMS_RUN_PG_PAYMENT_INTEGRATION -ErrorAction SilentlyContinue
  $env:ACMS_RUN_PG_ENGINE_INTEGRATION = '1'
  Step 'workflow/assignment/SLA integration (PG)' { npm run test:engines:pg } | Out-Null
  Remove-Item Env:ACMS_RUN_PG_ENGINE_INTEGRATION -ErrorAction SilentlyContinue
  Step 'test DB down' { docker compose -f compose.stage34-payment-test.yaml down } | Out-Null
}
$report | Set-Content verify-report.txt -Encoding UTF8
Write-Host "`n===== خلاصه =====" -ForegroundColor Yellow
$report | ForEach-Object { Write-Host $_ }
Write-Host "گزارش: verify-report.txt  — این فایل و در صورت FAIL فایل لاگ همان مرحله را بفرستید."
