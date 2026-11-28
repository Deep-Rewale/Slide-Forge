# Phase 3 manual QA — realistic multi-file planning workflow via curl.
# Run: powershell -ExecutionPolicy Bypass -File scripts\manual-qa.ps1
# Server must be on :4123 with AI_PROVIDER=mock (see the Phase 3 report).
#
# NOTE: PowerShell 5.1 mangles double quotes in arguments passed to native
# commands, so every JSON body is staged in a temp file and sent with
# --data-binary @file.
$ErrorActionPreference = 'Stop'
$base = 'http://localhost:4123/api'
$cookieFile = Join-Path $env:TEMP 'slideforge-qa-cookies.txt'
$cookie2 = Join-Path $env:TEMP 'slideforge-qa-cookies2.txt'
$bodyFile = Join-Path $env:TEMP 'slideforge-qa-body.json'
foreach ($file in @($cookieFile, $cookie2, $bodyFile)) {
  if (Test-Path $file) { Remove-Item $file }
}

function J([string]$text) { $text | ConvertFrom-Json }

# One HTTP helper: stages the body in a file, returns @{ code; body }.
function Invoke-Api {
  param([string]$Method, [string]$Url, [string]$Json, [string]$Cookie, [string]$CookieOut)
  $args = @('-s', '-X', $Method, '-o', '-', '-w', '|%{http_code}')
  if ($null -ne $Json -and $Json -ne '') {
    Set-Content -NoNewline -Encoding utf8 $bodyFile $Json
    $args += @('-H', 'Content-Type: application/json', '--data-binary', "@$bodyFile")
  }
  if ($Cookie) { $args += @('-b', $Cookie) }
  if ($CookieOut) { $args += @('-c', $CookieOut) }
  $raw = (curl.exe @args $Url) -join ''
  $split = $raw -split '\|'
  $code = [int]$split[-1]
  $body = ($split[0..($split.Count - 2)] -join '|')
  return @{ code = $code; body = $body }
}

$failures = 0
function Check([string]$label, [bool]$ok, [string]$detail = '') {
  if ($ok) { Write-Host "  ok   $label" }
  else { $script:failures++; Write-Host "  FAIL $label $detail" -ForegroundColor Red }
}

# 1. Health — AI status visible, no keys.
$health = J (Invoke-Api 'GET' "$base/health" $null).body
Check 'health ai configured (mock)' ($health.data.ai.configured -eq $true) ($health.data.ai | ConvertTo-Json -Compress)
Check 'health ai exposes no key material' (-not (($health.data.ai | ConvertTo-Json -Compress) -match 'Key|Bearer'))

# 2. Register + project.
$email = "qa-$([guid]::NewGuid().ToString('N').Substring(0,8))@slideforge.test"
$regRes = Invoke-Api 'POST' "$base/auth/register" ('{"email":"' + $email + '","password":"Sup3rSecret!pw","name":"QA User"}') $cookieFile $cookieFile
$reg = J $regRes.body
Check 'register -> 201' ($regRes.code -eq 201 -and $reg.success -eq $true) "got $($regRes.code) $($regRes.body)"
$projRes = Invoke-Api 'POST' "$base/projects" '{"name":"Phase 3 QA","description":"multi-file planning"}' $cookieFile $cookieFile
$projectId = (J $projRes.body).data.project._id
Check 'project created' ($projRes.code -eq 201 -and [bool]$projectId) "got $($projRes.code)"

# 3. Upload four real fixtures (2 + 2; cap is 3 per upload).
$fixtureDir = Join-Path (Join-Path (Join-Path $PSScriptRoot '..') 'test') 'fixtures'
$upload1 = J ((curl.exe -s -b $cookieFile -c $cookieFile -F "files=@$fixtureDir\sample.docx" -F "files=@$fixtureDir\sample.xlsx" "$base/projects/$projectId/files/upload") -join '')
$upload2 = J ((curl.exe -s -b $cookieFile -c $cookieFile -F "files=@$fixtureDir\sample.csv" -F "files=@$fixtureDir\sample.txt" "$base/projects/$projectId/files/upload") -join '')
$ids = @($upload1.data.files | ForEach-Object { $_.id }) + @($upload2.data.files | ForEach-Object { $_.id })
Check 'four files uploaded' ($ids.Count -eq 4) "got $($ids.Count)"

# 4. Wait for processing.
$deadline = (Get-Date).AddSeconds(90)
do {
  Start-Sleep -Milliseconds 500
  $statuses = @($ids | ForEach-Object { (J (Invoke-Api 'GET' "$base/files/$_/status" $null $cookieFile).body).data.status.processingStatus })
} while (($statuses -contains 'processing' -or $statuses -contains 'uploaded') -and (Get-Date) -lt $deadline)
Check 'all files processed' (@($statuses | Where-Object { $_ -eq 'processed' }).Count -eq 4) ($statuses -join ',')

# 5. Guard checks: unknown file id, too many files, bad slide count.
$unknown = Invoke-Api 'POST' "$base/projects/$projectId/presentation-plan" '{"fileIds":["ffffffffffffffffffffffff"]}' $cookieFile
Check 'unknown file id -> 404/422' ($unknown.code -in @(404, 422)) "got $($unknown.code)"
$eleven = '{"fileIds":[' + ((1..11 | ForEach-Object { '"' + $ids[0] + '"' }) -join ',') + ']}'
$tooMany = Invoke-Api 'POST' "$base/projects/$projectId/presentation-plan" $eleven $cookieFile
Check '11 fileIds -> 400' ($tooMany.code -eq 400) "got $($tooMany.code)"
$badSlides = Invoke-Api 'POST' "$base/projects/$projectId/presentation-plan" ('{"fileIds":["' + $ids[0] + '"],"slideCount":99}') $cookieFile
Check 'slideCount 99 -> 400' ($badSlides.code -eq 400) "got $($badSlides.code)"
$guardProject = J (Invoke-Api 'GET' "$base/projects/$projectId" $null $cookieFile).body
Check 'rejected requests created no records' (@($guardProject.data.project.presentations).Count -eq 0) "count=$(@($guardProject.data.project.presentations).Count)"

# 6. Plan from all four files.
$planBody = ConvertTo-Json @{
  fileIds    = $ids
  objective  = 'Summarize regional performance for the leadership team'
  audience   = 'Sales leadership'
  slideCount = 6
  title      = 'Regional Performance Review'
} -Compress
$createdRes = Invoke-Api 'POST' "$base/projects/$projectId/presentation-plan" $planBody $cookieFile
Check 'plan accepted -> 202' ($createdRes.code -eq 202) "got $($createdRes.code) $($createdRes.body)"
$created = J $createdRes.body
$presentationId = $created.data.presentation.id
Check 'starts as analyzing' ($created.data.presentation.status -eq 'analyzing') ($created.data.presentation.status)
Check 'aiMetadata provider/model recorded' ($created.data.presentation.aiMetadata.provider -eq 'mock' -and $created.data.presentation.aiMetadata.model -eq 'manual-qa-model') ($created.data.presentation.aiMetadata | ConvertTo-Json -Compress)

# 7. Poll until settled.
$deadline = (Get-Date).AddSeconds(30)
do {
  Start-Sleep -Milliseconds 400
  $view = J (Invoke-Api 'GET' "$base/presentations/$presentationId" $null $cookieFile).body
  $status = $view.data.presentation.status
} while ($status -eq 'analyzing' -and (Get-Date) -lt $deadline)
$presentation = $view.data.presentation
$plan = $presentation.plan
Check 'planned' ($status -eq 'planned') "$status / $($presentation.processingError)"
Check 'six slides' ($plan.slides.Count -eq 6) "$($plan.slides.Count)"
$allowed = @('title','agenda','section','executive-summary','text','comparison','metric','chart','table','timeline','process','quote','image','conclusion','appendix')
$typesOk = $true
foreach ($slide in $plan.slides) { if ($slide.type -notin $allowed) { $typesOk = $false } }
Check 'controlled slide types' $typesOk (($plan.slides | ForEach-Object { $_.type }) -join ',')
$seqOk = $true
for ($i = 0; $i -lt $plan.slides.Count; $i++) { if ($plan.slides[$i].slideNumber -ne ($i + 1)) { $seqOk = $false } }
Check 'sequential slide numbers' $seqOk
$refs = @($plan.slides | ForEach-Object { $_.sourceReferences })
Check 'slides cite sources' ($refs.Count -gt 0) "$($refs.Count) refs"
$formats = @($refs | ForEach-Object { $_.format } | Sort-Object -Unique)
Check 'all four formats cited' ($formats.Count -ge 4) ($formats -join ',')
Check 'refs carry human labels' (@($refs | Where-Object { -not $_.label }).Count -eq 0)
Check 'docx paragraphIndex present' (@($refs | Where-Object { $_.format -eq 'docx' -and $null -ne $_.paragraphIndex }).Count -gt 0)
Check 'xlsx sheet+cell present' (@($refs | Where-Object { $_.format -eq 'xlsx' -and $_.sheet -and $_.cell }).Count -gt 0)
Check 'csv row present' (@($refs | Where-Object { $_.format -eq 'csv' -and $_.row -ge 1 }).Count -gt 0)
Check 'txt line present' (@($refs | Where-Object { $_.format -eq 'txt' -and $_.line -ge 1 }).Count -gt 0)
Check 'analysis recorded facts' ($presentation.analysis.facts.Count -ge 4) "$($presentation.analysis.facts.Count)"
Check 'analysis found cross-file links' ($presentation.analysis.crossFileRelationships.Count -ge 1) "$($presentation.analysis.crossFileRelationships.Count)"
Check 'prompt versions recorded' ($presentation.aiMetadata.prompts.analysis -eq '1.0.0' -and $presentation.aiMetadata.prompts.planning -eq '1.0.0')
Check 'schema versions recorded' ($presentation.aiMetadata.schemas.analysis -eq '1.0.0' -and $presentation.aiMetadata.schemas.plan -eq '1.0.0')
$raw = $view | ConvertTo-Json -Depth 20 -Compress
Check 'no secrets in payload' ($raw -notmatch 'OPENAI_API_KEY|GEMINI_API_KEY|Bearer |sk-[A-Za-z0-9]{8}')
Check 'no raw prompt in payload' ($raw -notmatch 'SOURCE CONTENT|JSON schema:')
Check 'no storage paths in payload' ($raw -notmatch 'storage[\\/]')

# 8. Project listing includes the presentation outline.
$projView = J (Invoke-Api 'GET' "$base/projects/$projectId" $null $cookieFile).body
$listed = @($projView.data.project.presentations | Where-Object { $_.id -eq $presentationId })
Check 'project detail lists presentation' ($listed.Count -eq 1)
Check 'outline present in listing' ($listed[0].plan.slides.Count -eq 6)

# 9. PATCH, regenerate.
$patched = J (Invoke-Api 'PATCH' "$base/presentations/$presentationId" '{"title":"Regional Performance Review v2"}' $cookieFile).body
Check 'PATCH title -> v2' ($patched.data.presentation.title -eq 'Regional Performance Review v2') ($patched | ConvertTo-Json -Compress)
$regen = J (Invoke-Api 'POST' "$base/presentations/$presentationId/regenerate" '{}' $cookieFile).body
Check 'regenerate -> analyzing' ($regen.data.presentation.status -eq 'analyzing') ($regen | ConvertTo-Json -Compress)
$deadline = (Get-Date).AddSeconds(30)
do {
  Start-Sleep -Milliseconds 400
  $view = J (Invoke-Api 'GET' "$base/presentations/$presentationId" $null $cookieFile).body
  $status = $view.data.presentation.status
} while ($status -eq 'analyzing' -and (Get-Date) -lt $deadline)
Check 'regenerated -> planned' ($status -eq 'planned') "$status / $($view.data.presentation.processingError)"
Check 'regenerated keeps title' ($view.data.presentation.title -eq 'Regional Performance Review v2')

# 10. Ownership: a second user gets 404s; anonymous gets 401.
$email2 = "qa2-$([guid]::NewGuid().ToString('N').Substring(0,8))@slideforge.test"
Invoke-Api 'POST' "$base/auth/register" ('{"email":"' + $email2 + '","password":"Sup3rSecret!pw","name":"Stranger"}') $cookie2 $cookie2 | Out-Null
$foreign = Invoke-Api 'GET' "$base/presentations/$presentationId" $null $cookie2
Check 'stranger GET -> 404' ($foreign.code -eq 404) "got $($foreign.code)"
$anon = Invoke-Api 'GET' "$base/presentations/$presentationId" $null $null
Check 'anonymous GET -> 401' ($anon.code -eq 401) "got $($anon.code)"
$foreignPlan = Invoke-Api 'POST' "$base/projects/$projectId/presentation-plan" ('{"fileIds":["' + $ids[0] + '"]}') $cookie2
Check "plan on another user's project -> 404" ($foreignPlan.code -eq 404) "got $($foreignPlan.code)"

# 11. Delete.
$deleted = J (Invoke-Api 'DELETE' "$base/presentations/$presentationId" $null $cookieFile).body
Check 'DELETE -> ok' ($deleted.success -eq $true) ($deleted | ConvertTo-Json -Compress)
$gone = Invoke-Api 'GET' "$base/presentations/$presentationId" $null $cookieFile
Check 'deleted presentation -> 404' ($gone.code -eq 404) "got $($gone.code)"

Write-Host ""
if ($failures -eq 0) { Write-Host 'MANUAL QA: all checks passed.' -ForegroundColor Green }
else { Write-Host "MANUAL QA: $failures check(s) failed." -ForegroundColor Red; exit 1 }
