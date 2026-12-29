$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function New-Comparison($title, $labels, $rows, $name) {
  $canvas = [Drawing.Bitmap]::new(1232, (98 + 360 * $rows.Count))
  $graphics = [Drawing.Graphics]::FromImage($canvas)
  $heading = [Drawing.Font]::new('Segoe UI', 21, [Drawing.FontStyle]::Bold)
  $caption = [Drawing.Font]::new('Segoe UI', 12)
  try {
    $graphics.Clear([Drawing.Color]::FromArgb(22, 28, 34))
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.DrawString($title, $heading, [Drawing.Brushes]::WhiteSmoke, 20, 14)
    for ($column = 0; $column -lt 2; $column++) {
      $graphics.DrawString($labels[$column], $caption, [Drawing.Brushes]::LightGray, (20 + 604 * $column), 61)
    }
    for ($row = 0; $row -lt $rows.Count; $row++) {
      foreach ($column in 0..1) {
        $x = 20 + 604 * $column
        $y = 91 + 360 * $row
        $image = [Drawing.Image]::FromFile((Join-Path $PSScriptRoot $rows[$row].paths[$column]))
        try { $graphics.DrawImage($image, [Drawing.Rectangle]::new($x, $y, 588, 331)) }
        finally { $image.Dispose() }
        $graphics.DrawString($rows[$row].label, $caption, [Drawing.Brushes]::WhiteSmoke, $x, ($y + 333))
      }
    }
    $canvas.Save((Join-Path $PSScriptRoot "$name.png"), [Drawing.Imaging.ImageFormat]::Png)
  } finally { $graphics.Dispose(); $canvas.Dispose(); $heading.Dispose(); $caption.Dispose() }
}

$names = @('Cinematic reveal', 'Data Intelligence: plot and ledger', 'Cinematic: no-image intertitle', 'Data Intelligence: mixed units')
$matched = for ($i = 1; $i -le 4; $i++) {
  @{ label = $names[$i - 1]; paths = @("browser/opt-in-fixtures/slide-$i.png", "powerpoint/opt-in-fixtures/slide-$i.png") }
}
$revised = for ($i = 1; $i -le 4; $i++) {
  @{ label = $names[$i - 1]; paths = @("powerpoint/legacy-brief/slide-$i.png", "powerpoint/opt-in-fixtures/slide-$i.png") }
}
New-Comparison 'Same saved pins: browser and desktop PowerPoint' @('Browser workspace', 'Native PowerPoint') $matched 'browser-office'
New-Comparison 'Same pilot brief: legacy and opt-in compositions' @('Legacy Professional', 'Stage C opted in') $revised 'before-after'
New-Comparison 'Legacy table: native ID collision correction' @('Stage A original', 'Only the table object ID changed') @(
  @{ label = 'Corporate report / slide 5'; paths = @('powerpoint/id-regression/before.png', 'powerpoint/id-regression/after.png') }
) 'legacy-id-regression'
