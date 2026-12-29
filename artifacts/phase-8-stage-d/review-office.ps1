param([int]$Wave = 0, [switch]$VerifyEdits, [string]$Root = $PSScriptRoot,
  [string[]]$Manifests, [int]$Width = 960, [string]$Report = "office-$Wave.json", [string]$FontProofDirectory)
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
$folder = Join-Path $Root 'powerpoint'
$files = if ($Manifests) { foreach ($name in $Manifests) { Get-Item (Join-Path $Root $name) } }
  elseif ($Wave) { Get-Item (Join-Path $Root "wave-$Wave.json") }
  else { foreach ($number in 1..3) { Get-Item (Join-Path $Root "wave-$number.json") } }
if (!$files) { throw 'No browser/export manifests found.' }
if ($FontProofDirectory) { New-Item -ItemType Directory -Force $FontProofDirectory | Out-Null }

function Find-Object($slide, $slot) {
  foreach ($shape in $slide.Shapes) {
    if ($shape.Name -like "sf:*/$slot") { return $shape }
  }
  throw "Cannot find native $slot on slide $($slide.SlideIndex)."
}

$results = foreach ($inputManifest in $files) {
  $review = Get-Content -LiteralPath $inputManifest.FullName -Raw | ConvertFrom-Json
  foreach ($deck in $review) {
    $directory = Join-Path $folder $deck.theme
    New-Item -ItemType Directory -Force $directory | Out-Null
    $path = (Resolve-Path (Join-Path $Root "decks/$($deck.theme).pptx")).Path
    $primary = $deck.theme -notin @('legacy-brief', 'fallback-proof')
    $expected = if ($deck.values) { $deck.values } else { @(38,45,54,62) }
    $source = if ($deck.source) { $deck.source } else { 'pilot-log.csv' }
    $file = $app.Presentations.Open($path, -1, 0, -1)
    try {
      if ($file.Slides.Count -ne $deck.slides.Count) { throw "Wrong slide count: $($deck.theme)." }
      $charts = 0
      $tables = 0
      $pictures = 0
      $bounds = @()
      foreach ($slide in $file.Slides) {
        $slide.Export((Join-Path $directory ('slide-{0:00}.png' -f $slide.SlideIndex)), 'PNG', $Width, [int]($Width * 9 / 16))
        foreach ($shape in $slide.Shapes) {
          if ($shape.HasChart -eq -1) {
            $charts++
            if ($primary) {
              $values = $shape.Chart.SeriesCollection(1).Values
              if (($values -join ',') -ne ($expected -join ',')) { throw "Chart data changed: $($deck.theme)." }
            }
          }
          if ($shape.HasTable -eq -1) { $tables++ }
          if ($shape.Type -eq 13) { $pictures++ }
          if ($shape.Name -like 'sf:*' -and $shape.HasTextFrame -eq -1 -and $shape.TextFrame.HasText -eq -1) {
            $text = $shape.TextFrame2.TextRange
            if ($text.BoundWidth -gt $shape.Width + 4 -or $text.BoundHeight -gt $shape.Height + 6) {
              $bounds += [pscustomobject]@{ slide = $slide.SlideIndex; name = $shape.Name; text = $text.Text }
            }
          }
        }
      }
      if ($primary) {
        if ($charts -lt 1 -or $tables -lt 1 -or $pictures -lt 1) { throw "An expected native object is missing: $($deck.theme)." }
        $data = Find-Object $file.Slides.Item(9) 'table'
        if ($data.Table.Cell(5, 2).Shape.TextFrame.TextRange.Text -ne [string]$expected[-1]) { throw "Table data changed: $($deck.theme)." }
        if ((Find-Object $file.Slides.Item(8) 'footer').TextFrame.TextRange.Text -notlike "*${source}*") {
          throw "Citation was lost: $($deck.theme)."
        }
      }
      $file.SlideShowSettings.ShowType = 2
      $show = $file.SlideShowSettings.Run()
      try {
        $show.View.GotoSlide($file.Slides.Count, -1)
        if ($show.View.Slide.SlideIndex -ne $file.Slides.Count) { throw "Slideshow failed: $($deck.theme)." }
      } finally { $show.View.Exit() }
      if ($FontProofDirectory) { $file.SaveCopyAs((Join-Path $FontProofDirectory "$($deck.theme).pdf"), 32) }
      Write-Host "$($deck.theme): $($file.Slides.Count) desktop renders, $charts charts, $tables tables, $pictures pictures"
      [pscustomobject]@{ name = $deck.theme; count = $file.Slides.Count; charts = $charts; tables = $tables;
        pictures = $pictures; outlyingTextBounds = $bounds; slideshow = $true }
    } finally { $file.Saved = -1; $file.Close() }
  }
}

function Test-NativeEdits($path) {
  $temp = Join-Path "$env:LOCALAPPDATA/Temp/opencode" ("stage-d-edit-" + [guid]::NewGuid() + ".pptx")
  Copy-Item -LiteralPath $path -Destination $temp
  $copy = $app.Presentations.Open($temp, 0, 0, -1)
  try {
    $title = Find-Object $copy.Slides.Item(1) 'title'
    $rule = Find-Object $copy.Slides.Item(1) 'mark-1'
    $picture = Find-Object $copy.Slides.Item(13) 'hero'
    $cell = (Find-Object $copy.Slides.Item(9) 'table').Table.Cell(5, 2).Shape.TextFrame.TextRange
    $chart = Find-Object $copy.Slides.Item(8) 'chart'
    $title.TextFrame.TextRange.Text = 'Native edit test'
    $ruleLeft = $rule.Left + 2
    $pictureLeft = $picture.Left + 2
    $rule.Left = $ruleLeft
    $picture.Left = $pictureLeft
    $cell.Text = '64'
    $chart.Chart.ChartData.Activate()
    $book = $chart.Chart.ChartData.Workbook
    try { $book.Worksheets.Item(1).Range('B5').Value2 = [double]64 } finally { $book.Close($true) }
    $copy.Save()
  } finally { $copy.Saved = -1; $copy.Close() }
  $copy = $app.Presentations.Open($temp, -1, 0, -1)
  try {
    if ((Find-Object $copy.Slides.Item(1) 'title').TextFrame.TextRange.Text -ne 'Native edit test') { throw 'Text edit lost.' }
    if ([math]::Abs((Find-Object $copy.Slides.Item(1) 'mark-1').Left - $ruleLeft) -gt .1) { throw 'Shape movement lost.' }
    if ([math]::Abs((Find-Object $copy.Slides.Item(13) 'hero').Left - $pictureLeft) -gt .1) { throw 'Picture movement lost.' }
    if ((Find-Object $copy.Slides.Item(9) 'table').Table.Cell(5, 2).Shape.TextFrame.TextRange.Text -ne '64') { throw 'Table edit lost.' }
    $chart = Find-Object $copy.Slides.Item(8) 'chart'
    $chart.Chart.ChartData.Activate()
    $book = $chart.Chart.ChartData.Workbook
    try {
      if ($book.Worksheets.Item(1).Range('B5').Value2 -ne 64) { throw 'Workbook edit lost.' }
    } finally { $book.Close($false) }
  } finally { $copy.Saved = -1; $copy.Close(); Remove-Item -LiteralPath $temp }
}
foreach ($deck in $results) {
  $checkEdits = $VerifyEdits -and $deck.name -notin @('legacy-brief', 'fallback-proof')
  if ($checkEdits) {
    $path = (Resolve-Path (Join-Path $Root "decks/$($deck.name).pptx")).Path
    try { Test-NativeEdits $path } catch { throw "Native edit round trip failed for $($deck.name): $_" }
    Write-Host "$($deck.name): native edits survived save and reopen"
  }
  $deck | Add-Member -NotePropertyName editsReopened -NotePropertyValue $checkEdits
}
$build = (Get-Item 'C:\Program Files\Microsoft Office\root\Office16\POWERPNT.EXE').VersionInfo.ProductVersion
[pscustomobject]@{ application = $app.Version; build = $build; decks = @($results); editsReopened = $VerifyEdits.IsPresent } |
  ConvertTo-Json -Depth 8 | Set-Content (Join-Path $Root $Report) -Encoding UTF8
