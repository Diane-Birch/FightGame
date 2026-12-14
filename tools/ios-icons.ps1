# Derive the legacy iPhone bundle icon sizes from the existing project icon.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$baseDir = Split-Path -Parent $PSScriptRoot
$src = [Drawing.Image]::FromFile((Join-Path $baseDir 'art\Icon.png'))
try {
    foreach ($points in 29,40,60) {
        foreach ($scale in 2,3) {
            $px = $points * $scale
            $dst = [Drawing.Bitmap]::new($px, $px, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
            $g = [Drawing.Graphics]::FromImage($dst)
            try {
                $g.Clear([Drawing.Color]::FromArgb(37,23,35))
                $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                $g.DrawImage($src,0,0,$px,$px)
                $file = 'work\ios\AppIcon{0}x{0}@{1}x.png' -f $points,$scale
                $dst.Save((Join-Path $baseDir $file), [Drawing.Imaging.ImageFormat]::Png)
            } finally {
                $g.Dispose()
                $dst.Dispose()
            }
        }
    }
} finally { $src.Dispose() }
