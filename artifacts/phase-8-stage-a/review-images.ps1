param([switch] $SkipOffice)
$ErrorActionPreference = 'Stop'
$manifest = Get-Content (Join-Path $PSScriptRoot 'manifest.json') -Raw | ConvertFrom-Json
$native = Join-Path $PSScriptRoot 'powerpoint'
$sheets = Join-Path $PSScriptRoot 'contact-sheets'
New-Item -ItemType Directory -Force $native, $sheets | Out-Null

if (-not $SkipOffice) {
  $app = New-Object -ComObject PowerPoint.Application
  $results = foreach ($deck in $manifest.decks) {
    $directory = Join-Path $native $deck.id
    New-Item -ItemType Directory -Force $directory | Out-Null
    $file = $app.Presentations.Open((Join-Path $PSScriptRoot "decks/$($deck.id).pptx"), -1, 0, -1)
    try {
      if ($file.Slides.Count -ne $deck.slides) { throw "Unexpected Office slide count for $($deck.id)" }
      foreach ($slide in $file.Slides) {
        $slide.Export((Join-Path $directory ('slide-{0:00}.png' -f $slide.SlideIndex)), 'PNG', 960, 540)
      }
      $showSettings = $file.SlideShowSettings
      $showSettings.ShowType = 2
      $show = $showSettings.Run()
      try {
        $show.View.GotoSlide($deck.slides, -1)
        if ($show.View.Slide.SlideIndex -ne $deck.slides) { throw "Slideshow failed for $($deck.id)" }
      } finally { $show.View.Exit() }
      [pscustomobject]@{ deck = $deck.id; slides = $file.Slides.Count; slideshowReachedLastSlide = $true }
      Write-Host "$($deck.id): exported $($file.Slides.Count) desktop renders"
    } finally { $file.Saved = -1; $file.Close() }
  }
  $version = (Get-Item 'C:\Program Files\Microsoft Office\root\Office16\POWERPNT.EXE' -ErrorAction SilentlyContinue).VersionInfo.ProductVersion
  [pscustomobject]@{ application = $app.Version; build = $version; decks = @($results) } |
    ConvertTo-Json -Depth 4 | Set-Content (Join-Path $PSScriptRoot 'office-manifest.json') -Encoding UTF8
}

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
function Write-Sheet($header, $tiles, $columns, $path) {
  $rows = [Math]::Ceiling($tiles.Count / $columns)
  $pitchX = 354
  $pitchY = 223
  $bitmap = [Drawing.Bitmap]::new(($pitchX * $columns + 32), (78 + $pitchY * $rows))
  $g = [Drawing.Graphics]::FromImage($bitmap)
  $title = [Drawing.Font]::new('Segoe UI', 20, [Drawing.FontStyle]::Bold)
  $label = [Drawing.Font]::new('Segoe UI', 11)
  try {
    $g.Clear([Drawing.Color]::FromArgb(22, 31, 43))
    $g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawString($header, $title, [Drawing.Brushes]::White, 20, 16)
    for ($i = 0; $i -lt $tiles.Count; $i++) {
      $x = 20 + $pitchX * ($i % $columns)
      $y = 72 + $pitchY * [Math]::Floor($i / $columns)
      $image = [Drawing.Image]::FromFile($tiles[$i].path)
      try { $g.DrawImage($image, [Drawing.Rectangle]::new($x, $y, 336, 189)) } finally { $image.Dispose() }
      $g.DrawString($tiles[$i].label, $label, [Drawing.Brushes]::WhiteSmoke, $x, $y + 193)
    }
    $bitmap.Save($path, [Drawing.Imaging.ImageFormat]::Png)
  } finally { $label.Dispose(); $title.Dispose(); $g.Dispose(); $bitmap.Dispose() }
}
function New-Tile($engine, $deck, $number, $label) {
  $path = Join-Path $PSScriptRoot ('{0}/{1}/slide-{2:00}.png' -f $engine, $deck, $number)
  @{ path = $path; label = $label }
}
foreach ($deck in $manifest.decks) {
  foreach ($engine in @('browser', 'powerpoint')) {
    if ($engine -eq 'powerpoint' -and $SkipOffice) { continue }
    $tiles = for ($i = 1; $i -le $deck.slides; $i++) {
      New-Tile $engine $deck.id $i ("{0:00}  {1}" -f $i, $deck.types[$i - 1])
    }
    Write-Sheet "$($deck.id) / $engine / $($deck.theme)" $tiles 3 (Join-Path $sheets "$($deck.id)-$engine.png")
  }
}
if (-not $SkipOffice) {
  $tiles = foreach ($pair in @('atlas-professional:1', 'atlas-professional:3', 'atlas-professional:6', '03-financial-analysis:3',
      '09-data-heavy:4', 'atlas-dark:13')) {
    $id, $number = $pair.Split(':')
    foreach ($engine in @('browser', 'powerpoint')) {
      New-Tile $engine $id ([int]$number) "$id $number / $engine"
    }
  }
  Write-Sheet 'Same saved plan: browser vs. PowerPoint' $tiles 2 (Join-Path $sheets 'renderer-comparison.png')
  $atlas = $manifest.decks | Where-Object id -eq 'atlas-professional'
  $tiles = foreach ($type in @('title', 'section', 'comparison', 'chart', 'table', 'image', 'conclusion')) {
    $index = [Array]::IndexOf($atlas.types, $type)
    if ($index -lt 0) { throw "Missing atlas type $type" }
    foreach ($theme in @('professional', 'minimal', 'dark')) {
      New-Tile 'powerpoint' "atlas-$theme" ($index + 1) "$type / $theme"
    }
  }
  Write-Sheet 'Same slides in all three themes / PowerPoint' $tiles 3 (Join-Path $sheets 'theme-comparison.png')
}
