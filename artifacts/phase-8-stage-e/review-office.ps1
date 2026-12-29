param([string[]]$Profiles = @('proofs', 'common', 'genre'), [int]$Width = 960, [switch]$VerifyEdits,
  [string]$Report = 'office.json', [string[]]$Decks, [string]$Root = $PSScriptRoot, [switch]$CapturePdf)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path $Root).Path
$app = New-Object -ComObject PowerPoint.Application
$excel = if ($Profiles | Where-Object { $_ -in @('stage-f', 'stage-g', 'stage-h', 'stage-i', 'stage-j') }) { New-Object -ComObject Excel.Application }
$excelAnchor = if ($excel) { $excel.Workbooks.Add() }

function Native-Shape($slide, $name) {
  foreach ($shape in $slide.Shapes) {
    if ($shape.Name -eq $name) { return $shape }
  }
  throw "Missing native object on slide $($slide.SlideIndex): $name"
}

function Plain-Text($text) { return (($text -replace '\s+', ' ').Trim()) }

function Open-ChartWorkbook($shape) {
  try { $shape.Chart.ChartData.Activate() }
  catch {
    if (!$excel -or $_.Exception.HResult -ne -2147221164) { throw }
    # Retain a live Excel automation instance for the second launch attempt.
    $excelAnchor.Worksheets.Item(1).Name | Out-Null
    $shape.Chart.ChartData.Activate()
  }
  return $shape.Chart.ChartData.Workbook
}

function Test-ChartWorkbook($shape, $expected) {
  $book = Open-ChartWorkbook $shape
  try {
    $sheet = $book.Worksheets.Item(1)
    $labels = if ($expected.xValues) { $expected.xValues } else { $expected.categories }
    for ($n = 0; $n -lt $expected.series.Count; $n++) {
      $values = $expected.series[$n].values
      if ($sheet.Cells.Item(1, $n + 2).Value2 -cne $expected.series[$n].name) { throw 'Embedded series name changed.' }
      for ($row = 0; $row -lt $values.Count; $row++) {
        if ($sheet.Cells.Item($row + 2, 1).Value2 -cne $labels[$row]) { throw 'Embedded category or X value changed.' }
        $actual = $sheet.Cells.Item($row + 2, $n + 2).Value2
        $value = $values[$row]
        if (($null -eq $actual) -ne ($null -eq $value) -or ($null -ne $value -and $actual -ne $value)) {
          throw "Embedded value changed at row $($row + 2), series $($n + 1): $actual / $value."
        }
      }
    }
  } finally { $book.Close($false) }
}

function Test-NativeEdits($path, $objects) {
  $temp = Join-Path "$env:LOCALAPPDATA/Temp/opencode" ("stage-e-edit-" + [guid]::NewGuid() + ".pptx")
  Copy-Item -LiteralPath $path -Destination $temp
  try {
    foreach ($round in 1, 2) {
      $copy = $app.Presentations.Open($temp, $(if ($round -eq 1) { 0 } else { -1 }), 0, -1)
      try {
        foreach ($item in $objects.Values) {
          $shape = Native-Shape $copy.Slides.Item($item.page) $item.name
          switch ($item.kind) {
            'title' {
              if ($round -eq 1) { $shape.TextFrame.TextRange.Text = 'Stage E editable title' }
              elseif ($shape.TextFrame.TextRange.Text -ne 'Stage E editable title') { throw 'Text edit lost.' }
            }
            'table' {
              $cell = $shape.Table.Cell(2, 1).Shape.TextFrame.TextRange
              if ($round -eq 1) { $cell.Text = 'E review' }
              elseif ($cell.Text -ne 'E review') { throw 'Ledger edit lost.' }
            }
            'chart' {
              $book = Open-ChartWorkbook $shape
              try {
                $range = $book.Worksheets.Item(1).Range('B2')
                if ($round -eq 1) { $range.Value2 = [double]67 }
                elseif ($range.Value2 -ne 67) { throw 'Chart workbook edit lost.' }
              } finally { $book.Close($round -eq 1) }
            }
            default {
              if ($round -eq 1) { $item.newLeft = $shape.Left + 2; $shape.Left = $item.newLeft }
              elseif ([math]::Abs($shape.Left - $item.newLeft) -gt .1) { throw "$($item.kind) movement lost." }
            }
          }
        }
        if ($round -eq 1) { $copy.Save() }
      } finally { $copy.Saved = -1; $copy.Close() }
    }
  } finally { Remove-Item -LiteralPath $temp }
}

$results = foreach ($profile in $Profiles) {
  $manifest = if ($profile -in @('stage-f', 'stage-g', 'stage-h', 'stage-i', 'stage-j')) { "$profile-all.json" } else { "stage-e-$profile-all.json" }
  $review = Get-Content (Join-Path $root $manifest) -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($deck in $review) {
    if ($deck.workflowOnly) { continue }
    if ($Decks -and $deck.theme -notin $Decks) { continue }
    $directory = Join-Path $root "powerpoint/$($deck.theme)"
    New-Item -ItemType Directory -Force $directory | Out-Null
    $path = (Resolve-Path (Join-Path $root "decks/$($deck.theme).pptx")).Path
    $file = $app.Presentations.Open($path, -1, 0, -1)
    $objects = [ordered]@{}
    $counts = @{ chart = 0; table = 0; image = 0; shape = 0; inspectedWorkbooks = 0 }
    $bounds = @()
    $count = $file.Slides.Count
    try {
      if ($count -ne $deck.slides.Count) { throw "Wrong slide count: $($deck.theme)." }
      if ($CapturePdf) { $file.SaveCopyAs((Join-Path $directory 'font-proof.pdf'), 32) }
      foreach ($page in 1..$count) {
        $slide = $file.Slides.Item($page)
        $expected = $deck.slides[$page - 1]
        $slide.Export((Join-Path $directory ('slide-{0:00}.png' -f $page)), 'PNG', $Width, [int]($Width * 9 / 16))
        foreach ($item in $expected.native) {
          $shape = Native-Shape $slide $item.name
          $counts[$item.kind]++
          switch ($item.kind) {
            'chart' {
              if ($shape.HasChart -ne -1) { throw 'Expected an editable chart.' }
              if ($shape.Chart.SeriesCollection().Count -ne $item.series.Count) { throw 'Native chart series count changed.' }
              for ($n = 0; $n -lt $item.series.Count; $n++) {
                $series = $shape.Chart.SeriesCollection($n + 1)
                $labels = if ($item.xValues) { $item.xValues } else { $item.categories }
                $checkCache = !$item.chartType -or $null -notin $item.series[$n].values
                if (($checkCache -and ($series.Values -join '|') -ne ($item.series[$n].values -join '|')) -or
                    ($series.XValues -join '|') -ne ($labels -join '|')) { throw "Chart data changed: $($deck.theme) $page." }
              }
              if ($item.chartType) {
                Test-ChartWorkbook $shape $item
                $counts.inspectedWorkbooks++
              }
            }
            'table' {
              if ($shape.HasTable -ne -1 -or $shape.Table.Rows.Count -ne $item.rows.Count) { throw 'Expected a native table with exact row count.' }
              for ($row = 0; $row -lt $item.rows.Count; $row++) {
                if ($shape.Table.Columns.Count -ne $item.rows[$row].Count) { throw 'Wrong table column count.' }
                for ($col = 0; $col -lt $item.rows[$row].Count; $col++) {
                  $value = $shape.Table.Cell($row + 1, $col + 1).Shape.TextFrame.TextRange.Text
                  if ((Plain-Text $value) -cne (Plain-Text $item.rows[$row][$col])) { throw "Table text changed: $($deck.theme) $page $row/$col." }
                }
              }
            }
            'image' {
              if ($shape.Type -ne 13 -or (!$item.legacy -and !$shape.AlternativeText)) { throw 'Expected a native picture and alternative text.' }
              if ($item.ref) {
                if ($shape.AlternativeText -cne $item.alt -or
                    [math]::Abs($shape.Left - $item.box.x * 72) -gt .2 -or
                    [math]::Abs($shape.Top - $item.box.y * 72) -gt .2 -or
                    [math]::Abs($shape.Width - $item.box.w * 72) -gt .2 -or
                    [math]::Abs($shape.Height - $item.box.h * 72) -gt .2) {
                  throw "Source picture geometry or alternative text changed: $($deck.theme) $page $($item.name)."
                }
                $crop = $shape.PictureFormat.Crop
                if ([math]::Abs($crop.PictureWidth - $item.crop.w * 72) -gt .3 -or
                    [math]::Abs($crop.PictureHeight - $item.crop.h * 72) -gt .3 -or
                    [math]::Abs($crop.PictureOffsetX - (($item.crop.w - $item.box.w) / 2 - $item.crop.x) * 72) -gt .3 -or
                    [math]::Abs($crop.PictureOffsetY - (($item.crop.h - $item.box.h) / 2 - $item.crop.y) * 72) -gt .3) {
                  throw "Source picture crop changed: $($deck.theme) $page $($item.name)."
                }
              }
            }
            'shape' {
              if ($shape.Type -ne 9 -or $shape.Line.EndArrowheadStyle -ne 2 -or
                  [math]::Abs($shape.Left - $item.box.x * 72) -gt .2 -or
                  [math]::Abs($shape.Top - $item.box.y * 72) -gt .2 -or
                  [math]::Abs($shape.Width - [math]::Abs($item.dx * 72)) -gt .2 -or
                  [math]::Abs($shape.Height - [math]::Abs($item.dy * 72)) -gt .2) {
                throw "Connector geometry changed: $($deck.theme) $page $($item.name)."
              }
            }
          }
          $key = if ($profile -in @('stage-i', 'stage-j') -and $item.kind -eq 'shape') { 'connector' }
            elseif ($item.name -like '*/hero-secondary') { 'secondary' }
            elseif ($item.kind -eq 'chart' -and $item.chartType) { "chart-$($item.chartType)" }
            else { $item.kind }
          if (!$objects.Contains($key)) { $objects[$key] = @{ name = $item.name; page = $page; kind = $item.kind; newLeft = 0 } }
        }
        if ($expected.citation) {
          $footer = $slide.Shapes | Where-Object Name -like 'sf:*/footer' | Select-Object -First 1
          if (!$footer -or (Plain-Text $footer.TextFrame.TextRange.Text) -cne (Plain-Text $expected.citation)) {
            throw "Citation changed: $($deck.theme) $page."
          }
        }
        foreach ($credit in $expected.credits) {
          $label = Native-Shape $slide $credit.name
          if ((Plain-Text $label.TextFrame.TextRange.Text) -cne (Plain-Text $credit.text)) {
            throw "Picture credit changed: $($deck.theme) $page."
          }
        }
        foreach ($token in $expected.tokens) {
          $shape = Native-Shape $slide $token.name
          $font = $shape.TextFrame2.TextRange.Characters(1, 1).Font
          $hex = $token.color
          $rgb = [Convert]::ToInt32(($hex.Substring(4, 2) + $hex.Substring(2, 2) + $hex.Substring(0, 2)), 16)
          $actualColor = $font.Fill.ForeColor.RGB
          if ($font.Name -cne $token.face -or $actualColor -ne $rgb) {
            throw "Native customization changed: $($deck.theme) $page $($token.name): $($font.Name)/$actualColor, expected $($token.face)/$rgb."
          }
        }
        foreach ($shape in $slide.Shapes) {
          if ($profile -in @('stage-h', 'stage-i', 'stage-j') -and !$objects.Contains('title') -and $shape.HasTextFrame -eq -1 -and
              $shape.TextFrame.HasText -eq -1 -and (Plain-Text $shape.TextFrame.TextRange.Text) -ceq (Plain-Text $expected.title)) {
            $objects.title = @{ name = $shape.Name; page = $page; kind = 'title'; newLeft = 0 }
          }
          if (!$objects.Contains('title') -and $shape.Name -like 'sf:*/title') {
            $objects.title = @{ name = $shape.Name; page = $page; kind = 'title'; newLeft = 0 }
          }
          if (!$objects.Contains('shape') -and $shape.Name -like 'sf:*/mark-1') {
            $objects.shape = @{ name = $shape.Name; page = $page; kind = 'shape'; newLeft = 0 }
          }
          if ($shape.Name -like 'sf:*' -and $shape.HasTextFrame -eq -1 -and $shape.TextFrame.HasText -eq -1) {
            $text = $shape.TextFrame2.TextRange
            $widthDelta = $text.BoundWidth - $shape.Width
            $heightDelta = $text.BoundHeight - $shape.Height
            if ($widthDelta -gt 4 -or $heightDelta -gt 6) {
              $bounds += @{ slide = $page; name = $shape.Name; text = $text.Text; widthDelta = $widthDelta; heightDelta = $heightDelta }
            }
          }
        }
      }
      $file.SlideShowSettings.ShowType = 2
      $show = $file.SlideShowSettings.Run()
      try {
        $show.View.GotoSlide($count, -1)
        if ($show.View.Slide.SlideIndex -ne $count) { throw "Slideshow failed: $($deck.theme)." }
      } finally { $show.View.Exit() }
    } finally { $file.Saved = -1; $file.Close() }
    if ($VerifyEdits) { Test-NativeEdits $path $objects }
    Write-Host "$($deck.theme): $count desktop renders, $($bounds.Count) text bounds outliers, $($counts.chart) charts, $($counts.table) tables, $($counts.image) pictures"
    [pscustomobject]@{ name = $deck.theme; count = $count; charts = $counts.chart; tables = $counts.table; pictures = $counts.image;
      connectors = $counts.shape; inspectedWorkbooks = $counts.inspectedWorkbooks;
      textBounds = $bounds; slideshow = $true; editRoundTrip = $(if ($VerifyEdits) { @($objects.Keys) } else { @() }) }
  }
}
$build = (Get-Item 'C:\Program Files\Microsoft Office\root\Office16\POWERPNT.EXE').VersionInfo.ProductVersion
[pscustomobject]@{ application = $app.Version; build = $build; width = $Width; decks = @($results) } |
  ConvertTo-Json -Depth 10 | Set-Content (Join-Path $root $Report) -Encoding UTF8
if ($excelAnchor) { $excelAnchor.Close($false) }
if ($excel) { $excel.Quit() }
