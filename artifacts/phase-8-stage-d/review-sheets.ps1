$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$themes = [ordered]@{
  'boardroom' = 'Boardroom'; 'swiss-grid' = 'Swiss Grid'; 'data-intelligence' = 'Data Intelligence'; 'cinematic' = 'Cinematic'
  'venture' = 'Venture'; 'dispatch' = 'Dispatch'; 'research-folio' = 'Research Folio'; 'obsidian-systems' = 'Obsidian Systems'
  'studio-pop' = 'Studio Pop'; 'atelier' = 'Atelier'; 'campaign-signal' = 'Campaign Signal'
}
function Tile($engine, $theme, $slide, $caption) {
  @{ image = Join-Path $PSScriptRoot ('{0}/{1}/slide-{2:00}.png' -f $engine, $theme, $slide); text = $caption }
}
function Sheet($name, $title, $tiles, $columns = 3, $width = 450, [switch]$Gray) {
  $height = [int]($width * 9 / 16)
  $pitchX = $width + 18
  $pitchY = $height + 35
  $rows = [Math]::Ceiling($tiles.Count / $columns)
  $bitmap = [Drawing.Bitmap]::new(($columns * $pitchX + 22), ($rows * $pitchY + 72))
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  $heading = [Drawing.Font]::new('Segoe UI', 23, [Drawing.FontStyle]::Bold)
  $caption = [Drawing.Font]::new('Segoe UI', 11)
  $attributes = [Drawing.Imaging.ImageAttributes]::new()
  if ($Gray) {
    $g = [Drawing.Imaging.ColorMatrix]::new()
    $g.Matrix00 = $g.Matrix01 = $g.Matrix02 = 0.2126
    $g.Matrix10 = $g.Matrix11 = $g.Matrix12 = 0.7152
    $g.Matrix20 = $g.Matrix21 = $g.Matrix22 = 0.0722
    $attributes.SetColorMatrix($g)
  }
  try {
    $graphics.Clear([Drawing.Color]::FromArgb(22, 28, 35))
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.DrawString($title, $heading, [Drawing.Brushes]::White, 18, 14)
    for ($i = 0; $i -lt $tiles.Count; $i++) {
      $x = 18 + $pitchX * ($i % $columns)
      $y = 66 + $pitchY * [Math]::Floor($i / $columns)
      $asset = [Drawing.Image]::FromFile($tiles[$i].image)
      try {
        $rect = [Drawing.Rectangle]::new($x, $y, $width, $height)
        $graphics.DrawImage($asset, $rect, 0, 0, $asset.Width, $asset.Height, [Drawing.GraphicsUnit]::Pixel, $attributes)
      } finally { $asset.Dispose() }
      $graphics.DrawString($tiles[$i].text, $caption, [Drawing.Brushes]::WhiteSmoke, $x, ($y + $height + 5))
    }
    $bitmap.Save((Join-Path $PSScriptRoot "sheets/$name.png"), [Drawing.Imaging.ImageFormat]::Png)
  } finally { $attributes.Dispose(); $graphics.Dispose(); $bitmap.Dispose(); $heading.Dispose(); $caption.Dispose() }
}

New-Item -ItemType Directory -Force (Join-Path $PSScriptRoot 'sheets') | Out-Null
foreach ($theme in $themes.Keys) {
  $typeNames = @('Cover', 'Agenda', 'Section', 'Summary', 'Narrative', 'Comparison', 'Metric', 'Chart', 'Table',
    'Timeline', 'Process', 'Quote', 'Image', 'Conclusion', 'Appendix')
  $tiles = for ($n = 1; $n -le $typeNames.Count; $n++) {
    Tile 'powerpoint' $theme $n ("{0:00} / {1}" -f $n, $typeNames[$n - 1])
  }
  Sheet "$theme-atlas" "$($themes[$theme]) / 15-slide desktop atlas" $tiles 3 456
}
$beats = [ordered]@{ cover = 1; section = 3; narrative = 5; 'data-and-evidence' = 8; conclusion = 14 }
foreach ($beat in $beats.Keys) {
  $tiles = foreach ($theme in $themes.Keys) { Tile 'powerpoint' $theme $beats[$beat] $themes[$theme] }
  Sheet $beat "Same pilot brief / $beat" $tiles
}
$sets = foreach ($theme in $themes.Keys) {
  foreach ($n in @(1, 3, 8, 14)) { Tile 'powerpoint' $theme $n "$($themes[$theme]) / $($typeNames[$n - 1])" }
}
Sheet 'system-color' 'Eleven design systems / cover, section, evidence, close' $sets 4 344
Sheet 'system-grayscale' 'Eleven design systems / color removed' $sets 4 344 -Gray
$tables = foreach ($theme in $themes.Keys) { Tile 'powerpoint' $theme 9 $themes[$theme] }
Sheet 'native-ledgers' 'Native evidence ledgers / same source rows' $tables

$groups = @(@('boardroom','swiss-grid','data-intelligence','cinematic'), @('venture','dispatch','research-folio','obsidian-systems'),
  @('studio-pop','atelier','campaign-signal'))
for ($wave = 0; $wave -lt $groups.Count; $wave++) {
  $tiles = foreach ($theme in $groups[$wave]) {
    foreach ($index in @(1, 8)) {
      foreach ($surface in @('browser', 'powerpoint')) {
        Tile $surface $theme $index "$($themes[$theme]) / $($typeNames[$index - 1]) / $surface"
      }
    }
  }
  Sheet "browser-office-$($wave + 1)" "Matched workspace and PowerPoint / Wave $($wave + 1)" $tiles 2 520
}
$legacy = foreach ($sample in @(@('cinematic',1), @('swiss-grid',3), @('data-intelligence',8), @('atelier',14))) {
  $theme, $slide = $sample
  Tile 'powerpoint' 'legacy-brief' $slide "Legacy Professional / $($typeNames[$slide - 1])"
  Tile 'powerpoint' $theme $slide "$($themes[$theme]) / $($typeNames[$slide - 1])"
}
Sheet 'legacy-premium' 'Same input / legacy and premium' $legacy 2 520
$cases = @('Missing picture', 'Unlike units', 'Japanese title; long copy retained in notes', 'Arabic heading / RTL')
$fallbacks = for ($n = 1; $n -le $cases.Count; $n++) {
  Tile 'powerpoint' 'fallback-proof' $n $cases[$n - 1]
}
Sheet 'fallbacks' 'Native fallback proof / Office' $fallbacks 2 520
$fontProof = @(
  (Tile 'powerpoint' 'dispatch' 1 'Georgia / approved serif fallback'),
  (Tile 'powerpoint' 'swiss-grid' 1 'Arial and Consolas / approved defaults'),
  (Tile 'powerpoint' 'fallback-proof' 3 'Yu Gothic / Japanese heading'),
  (Tile 'powerpoint' 'fallback-proof' 4 'Arial / Arabic heading')
)
Sheet 'fonts' 'Font decisions / sampled PowerPoint slides' $fontProof 2 520
