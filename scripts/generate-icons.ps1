param(
  [string]$SourcePath = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$AssetsDir = Join-Path $ProjectRoot "assets"
$PublicIconsDir = Join-Path $ProjectRoot "public\icons"
$PublicAssetsDir = Join-Path $ProjectRoot "public\assets"

New-Item -ItemType Directory -Force -Path $AssetsDir | Out-Null
New-Item -ItemType Directory -Force -Path $PublicIconsDir | Out-Null
New-Item -ItemType Directory -Force -Path $PublicAssetsDir | Out-Null

if (-not $SourcePath) {
  $candidates = @(
    (Join-Path $AssetsDir "icon.png"),
    (Join-Path $AssetsDir "custom-logo.png"),
    (Join-Path $AssetsDir "custom-logo.jpg"),
    (Join-Path $AssetsDir "custom-logo.jpeg"),
    (Join-Path $AssetsDir "logo.png")
  )
  foreach ($candidate in $candidates) {
    if (Test-Path $candidate) {
      $SourcePath = $candidate
      break
    }
  }
}

if (-not $SourcePath -or -not (Test-Path $SourcePath)) {
  Write-Error "No custom logo image found in '$AssetsDir'. Place icon.png, custom-logo.png, or logo.png in assets/ and re-run."
  exit 1
}

Write-Host "Generating transparent Screenly icons from: $SourcePath"

$src = New-Object System.Drawing.Bitmap($SourcePath)
$w = $src.Width
$h = $src.Height
$rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
$srcData = $src.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bytes = New-Object 'byte[]' ($w * $h * 4)
[System.Runtime.InteropServices.Marshal]::Copy($srcData.Scan0, $bytes, 0, $bytes.Length)
$src.UnlockBits($srcData)
$src.Dispose()

$total = $w * $h
$visited = New-Object 'bool[]' $total
$bgMask = New-Object 'bool[]' $total
$queue = New-Object 'int[]' $total
$qHead = 0
$qTail = 0

# Check if source already has meaningful transparency
$alreadyTransparent = $false
foreach ($sampleIdx in @(0, ($w - 1), (($h - 1) * $w), ($total - 1))) {
  if ($bytes[$sampleIdx * 4 + 3] -lt 128) {
    $alreadyTransparent = $true
  }
}

if (-not $alreadyTransparent) {
  foreach ($s in @(0, ($w - 1), (($h - 1) * $w), ($total - 1))) {
    $visited[$s] = $true
    $queue[$qTail++] = $s
  }

  while ($qHead -lt $qTail) {
    $idx = $queue[$qHead++]
    $p = $idx * 4
    $b = $bytes[$p]; $g = $bytes[$p + 1]; $r = $bytes[$p + 2]
    $lum = [Math]::Max($r, [Math]::Max($g, $b))
    if ($lum -le 24) {
      $bgMask[$idx] = $true
      $x = $idx % $w
      $y = [int](($idx - $x) / $w)
      if ($x -gt 0) { $n = $idx - 1; if (-not $visited[$n]) { $visited[$n] = $true; $queue[$qTail++] = $n } }
      if ($x -lt ($w - 1)) { $n = $idx + 1; if (-not $visited[$n]) { $visited[$n] = $true; $queue[$qTail++] = $n } }
      if ($y -gt 0) { $n = $idx - $w; if (-not $visited[$n]) { $visited[$n] = $true; $queue[$qTail++] = $n } }
      if ($y -lt ($h - 1)) { $n = $idx + $w; if (-not $visited[$n]) { $visited[$n] = $true; $queue[$qTail++] = $n } }
    }
  }
}

$outBytes = New-Object 'byte[]' ($total * 4)
$minX = $w; $minY = $h; $maxX = 0; $maxY = 0
$foundContent = $false

for ($idx = 0; $idx -lt $total; $idx++) {
  $p = $idx * 4
  if ($alreadyTransparent) {
    $a = [int]$bytes[$p + 3]
    $outBytes[$p] = $bytes[$p]; $outBytes[$p + 1] = $bytes[$p + 1]; $outBytes[$p + 2] = $bytes[$p + 2]; $outBytes[$p + 3] = [byte]$a
  } elseif ($bgMask[$idx]) {
    $a = 0
    $outBytes[$p] = 0; $outBytes[$p + 1] = 0; $outBytes[$p + 2] = 0; $outBytes[$p + 3] = 0
  } else {
    $b = $bytes[$p]; $g = $bytes[$p + 1]; $r = $bytes[$p + 2]
    $lum = [Math]::Max($r, [Math]::Max($g, $b))
    $alpha = if ($lum -lt 32) { [int](($lum / 32.0) * 185) + 60 } else { 255 }
    $x = $idx % $w
    $y = [int](($idx - $x) / $w)
    $bgNeighbors = 0
    for ($dy = -1; $dy -le 1; $dy++) {
      for ($dx = -1; $dx -le 1; $dx++) {
        $nx = $x + $dx; $ny = $y + $dy
        if ($nx -ge 0 -and $nx -lt $w -and $ny -ge 0 -and $ny -lt $h) {
          if ($bgMask[$ny * $w + $nx]) { $bgNeighbors++ }
        }
      }
    }
    if ($bgNeighbors -ge 6 -and $lum -lt 70) {
      $alpha = 0
    } elseif ($bgNeighbors -ge 2) {
      $alpha = [int]($alpha * (1.0 - ($bgNeighbors * 0.12)))
    }
    $a = [Math]::Min(255, [Math]::Max(0, $alpha))
    $outBytes[$p] = $bytes[$p]; $outBytes[$p + 1] = $bytes[$p + 1]; $outBytes[$p + 2] = $bytes[$p + 2]; $outBytes[$p + 3] = [byte]$a
  }

  if ($a -gt 40) {
    $foundContent = $true
    $x = $idx % $w
    $y = [int](($idx - $x) / $w)
    if ($x -lt $minX) { $minX = $x }
    if ($y -lt $minY) { $minY = $y }
    if ($x -gt $maxX) { $maxX = $x }
    if ($y -gt $maxY) { $maxY = $y }
  }
}

$cutBmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$cutData = $cutBmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::WriteOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
[System.Runtime.InteropServices.Marshal]::Copy($outBytes, 0, $cutData.Scan0, $outBytes.Length)
$cutBmp.UnlockBits($cutData)

function Get-SquareCropRect([System.Drawing.Bitmap]$bmp, [int]$x0, [int]$y0, [int]$x1, [int]$y1, [double]$padRatio) {
  if (-not $foundContent) {
    $side = [Math]::Min($bmp.Width, $bmp.Height)
    return New-Object System.Drawing.RectangleF(
      [float](($bmp.Width - $side) / 2.0),
      [float](($bmp.Height - $side) / 2.0),
      [float]$side,
      [float]$side
    )
  }
  $cw = [Math]::Max(1, $x1 - $x0 + 1)
  $ch = [Math]::Max(1, $y1 - $y0 + 1)
  $baseSide = [Math]::Max($cw, $ch)
  $paddedSide = [double]$baseSide * (1.0 + ($padRatio * 2.0))
  $cx = ($x0 + $x1) / 2.0
  $cy = ($y0 + $y1) / 2.0
  return New-Object System.Drawing.RectangleF(
    [float]($cx - ($paddedSide / 2.0)),
    [float]($cy - ($paddedSide / 2.0)),
    [float]$paddedSide,
    [float]$paddedSide
  )
}

function Save-TransparentPng([System.Drawing.Bitmap]$bmp, [System.Drawing.RectangleF]$cropRect, [int]$size, [string]$outFile) {
  $scale = if ($size -lt 128) { 4 } else { 2 }
  $workSize = $size * $scale
  $work = New-Object System.Drawing.Bitmap($workSize, $workSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $wg = [System.Drawing.Graphics]::FromImage($work)
  $wg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $wg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $wg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $wg.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $wg.Clear([System.Drawing.Color]::Transparent)
  $destRect = New-Object System.Drawing.RectangleF(0, 0, [float]$workSize, [float]$workSize)
  $wg.DrawImage($bmp, $destRect, $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
  $wg.Dispose()

  $dest = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($dest)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.DrawImage($work, 0, 0, $size, $size)
  $g.Dispose()
  $work.Dispose()

  $dest.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
  $dest.Dispose()
}

# Tight crop for small toolbar icons so hourglass silhouette stands out cleanly
$iconCrop = Get-SquareCropRect $cutBmp $minX $minY $maxX $maxY 0.04
foreach ($size in @(16, 32, 48, 128)) {
  $outPath = Join-Path $PublicIconsDir "icon-$size.png"
  Save-TransparentPng $cutBmp $iconCrop $size $outPath
  Write-Host "  Generated $outPath ($size x $size)"
}

# Balanced padding for Popup & Dashboard floating transparent UI logo
$uiCrop = Get-SquareCropRect $cutBmp $minX $minY $maxX $maxY 0.05
$logoOut = Join-Path $PublicAssetsDir "logo.png"
Save-TransparentPng $cutBmp $uiCrop 256 $logoOut
Write-Host "  Generated $logoOut (256 x 256)"

$cutBmp.Dispose()
