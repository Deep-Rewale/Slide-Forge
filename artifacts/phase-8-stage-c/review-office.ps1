$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
$folder = Join-Path $PSScriptRoot 'powerpoint'
$manifest = Get-Content (Join-Path $PSScriptRoot 'browser-manifest.json') -Raw | ConvertFrom-Json
$results = foreach ($deck in $manifest) {
  $directory = Join-Path $folder $deck.name
  New-Item -ItemType Directory -Force $directory | Out-Null
  $file = $app.Presentations.Open((Join-Path $PSScriptRoot "decks/$($deck.name).pptx"), -1, 0, -1)
  try {
    if ($file.Slides.Count -ne $deck.slides) { throw "Wrong slide count: $($deck.name)" }
    foreach ($slide in $file.Slides) {
      $slide.Export((Join-Path $directory ('slide-{0}.png' -f $slide.SlideIndex)), 'PNG', 960, 540)
    }
    $file.SlideShowSettings.ShowType = 2
    $show = $file.SlideShowSettings.Run()
    try {
      $show.View.GotoSlide($deck.slides, -1)
      if ($show.View.Slide.SlideIndex -ne $deck.slides) { throw 'Could not reach the last slide.' }
    } finally { $show.View.Exit() }
    [pscustomobject]@{ deck = $deck.name; slides = $file.Slides.Count; slideshowReachedLastSlide = $true }
  } finally { $file.Saved = -1; $file.Close() }
}

# The Stage A corporate table is a known collision. Export fresh images from
# both packages in the same Office process, then compare the pixels via PNG hash.
New-Item -ItemType Directory -Force (Join-Path $folder 'id-regression') | Out-Null
$pairs = @{
  before = Join-Path $PSScriptRoot '../phase-8-stage-a/decks/01-corporate.pptx'
  after = Join-Path $PSScriptRoot 'decks/corporate-ids-corrected.pptx'
}
foreach ($key in @('before', 'after')) {
  $file = $app.Presentations.Open((Resolve-Path $pairs[$key]).Path, -1, 0, -1)
  try { $file.Slides.Item(5).Export((Join-Path $folder "id-regression/$key.png"), 'PNG', 960, 540) }
  finally { $file.Saved = -1; $file.Close() }
}
$sameRender = (Get-FileHash (Join-Path $folder 'id-regression/before.png')).Hash -eq (Get-FileHash (Join-Path $folder 'id-regression/after.png')).Hash
if (-not $sameRender) { throw 'The ID-only repair changed the desktop render.' }

function Find-Shape($slide, $slot) {
  foreach ($shape in $slide.Shapes) {
    if ($shape.Name -like "sf:*/$slot") { return $shape }
  }
  throw "Cannot find $slot on slide $($slide.SlideIndex)"
}

$temp = Join-Path "$env:LOCALAPPDATA/Temp/opencode" ("stage-c-office-" + [guid]::NewGuid().ToString() + ".pptx")
Copy-Item (Join-Path $PSScriptRoot 'decks/opt-in-fixtures.pptx') $temp
$edited = $app.Presentations.Open($temp, 0, 0, -1)
try {
  $headline = Find-Shape $edited.Slides.Item(1) 'title'
  $image = Find-Shape $edited.Slides.Item(1) 'hero'
  $chart = Find-Shape $edited.Slides.Item(2) 'chart'
  $table = Find-Shape $edited.Slides.Item(2) 'table'
  if ($chart.HasChart -ne -1 -or $table.HasTable -ne -1 -or $image.Type -ne 13) { throw 'Expected a native chart, table and picture.' }
  if ($headline.TextFrame.TextRange.Text -ne 'Making room for repair') { throw 'Incorrect headline.' }
  if ($table.Table.Cell(5, 2).Shape.TextFrame.TextRange.Text -ne '62') { throw 'Incorrect table value.' }
  if ((Find-Shape $edited.Slides.Item(2) 'footer').TextFrame.TextRange.Text -notlike '*pilot-log.csv*') { throw 'Citation missing.' }
  $values = $chart.Chart.SeriesCollection(1).Values
  if (($values -join ',') -ne '38,45,54,62') { throw 'Incorrect PowerPoint chart values.' }
  $chart.Chart.ChartData.Activate()
  $book = $chart.Chart.ChartData.Workbook
  try {
    $cell = $book.Worksheets.Item(1).Range('B5')
    if ($cell.Value2 -ne 62) { throw 'Incorrect embedded workbook value.' }
    $cell.Value2 = [double]64
  } finally { $book.Close($true) }
  $headline.TextFrame.TextRange.Text = 'Review edit: Making room for repair'
  $table.Table.Cell(5, 2).Shape.TextFrame.TextRange.Text = '64'
  $image.Left = 1
  $edited.Save()
} finally { $edited.Saved = -1; $edited.Close() }
$reopened = $app.Presentations.Open($temp, -1, 0, -1)
try {
  if ((Find-Shape $reopened.Slides.Item(1) 'title').TextFrame.TextRange.Text -notlike 'Review edit:*') { throw 'Text edit did not persist.' }
  if ((Find-Shape $reopened.Slides.Item(2) 'table').Table.Cell(5, 2).Shape.TextFrame.TextRange.Text -ne '64') { throw 'Table edit did not persist.' }
  if ((Find-Shape $reopened.Slides.Item(1) 'hero').Left -ne 1) { throw 'Picture movement did not persist.' }
  $chart = Find-Shape $reopened.Slides.Item(2) 'chart'
  $chart.Chart.ChartData.Activate()
  $book = $chart.Chart.ChartData.Workbook
  try {
    if ($book.Worksheets.Item(1).Range('B5').Value2 -ne 64) { throw 'Workbook edit did not persist.' }
  } finally { $book.Close($false) }
} finally { $reopened.Saved = -1; $reopened.Close() }
Remove-Item -LiteralPath $temp
$build = (Get-Item 'C:\Program Files\Microsoft Office\root\Office16\POWERPNT.EXE').VersionInfo.ProductVersion
[pscustomobject]@{ version = $app.Version; build = $build; decks = @($results);
  legacyTableRenderIdentical = $sameRender; nativeTextTableWorkbookPictureEditsReopened = $true } |
  ConvertTo-Json -Depth 5 | Set-Content (Join-Path $PSScriptRoot 'office-manifest.json') -Encoding UTF8
