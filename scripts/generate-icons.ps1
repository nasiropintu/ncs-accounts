# Rebuild web, Windows and Android app icons from the transparent light/dark logo masters.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$lightPath = Join-Path $root 'branding\app-logo-light.png'
$darkPath = Join-Path $root 'branding\app-logo-dark.png'
if (!(Test-Path $lightPath) -or !(Test-Path $darkPath)) { throw 'Missing transparent logo masters in branding/.' }
$light = [System.Drawing.Bitmap]::new($lightPath)
$dark = [System.Drawing.Bitmap]::new($darkPath)

function Save-Logo {
    param([System.Drawing.Bitmap]$Image,[string]$Path,[int]$Width,[int]$Height=$Width)
    $folder = Split-Path -Parent $Path
    if (!(Test-Path $folder)) { New-Item -ItemType Directory -Path $folder -Force | Out-Null }
    $out = [System.Drawing.Bitmap]::new($Width,$Height,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($out)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($Image,0,0,$Width,$Height)
    $g.Dispose()
    $out.Save($Path,[System.Drawing.Imaging.ImageFormat]::Png)
    $out.Dispose()
}

function Save-Ico {
    param([System.Drawing.Bitmap]$Image,[string]$Path)
    $sizes = @(256,128,64,48,32,16)
    $entries = @()
    foreach ($size in $sizes) {
        $stream = [System.IO.MemoryStream]::new()
        $bitmap = [System.Drawing.Bitmap]::new($size,$size,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bitmap)
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($Image,0,0,$size,$size)
        $g.Dispose()
        $bitmap.Save($stream,[System.Drawing.Imaging.ImageFormat]::Png)
        $entries += ,@{ Size=$size; Bytes=$stream.ToArray() }
        $stream.Dispose(); $bitmap.Dispose()
    }
    $file = [System.IO.File]::Create($Path)
    $writer = [System.IO.BinaryWriter]::new($file)
    $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$entries.Count)
    $offset = 6 + 16 * $entries.Count
    foreach ($entry in $entries) {
        $dimension = if ($entry.Size -eq 256) { [byte]0 } else { [byte]$entry.Size }
        $writer.Write($dimension); $writer.Write($dimension); $writer.Write([byte]0); $writer.Write([byte]0)
        $writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$entry.Bytes.Length); $writer.Write([uint32]$offset)
        $offset += $entry.Bytes.Length
    }
    foreach ($entry in $entries) { $writer.Write($entry.Bytes) }
    $writer.Dispose(); $file.Dispose()
}

# PWA, Apple touch, invoice, desktop, and logo-file variants.
Save-Logo $light (Join-Path $root 'icon-512.png') 512
Save-Logo $light (Join-Path $root 'icon-192.png') 192
Save-Logo $dark (Join-Path $root 'icon-512-dark.png') 512
Save-Logo $dark (Join-Path $root 'icon-192-dark.png') 192
Save-Logo $light (Join-Path $root 'logo-icon-black.png') 512
Save-Logo $dark (Join-Path $root 'logo-icon-white.png') 512
Save-Logo $light (Join-Path $root 'build\icon.png') 512
Save-Ico $light (Join-Path $root 'build\icon.ico')

# Capacitor copies these resources into the Android app during android-setup.
$mipmaps = @(
    @{ folder='mipmap-mdpi'; launcher=48; fg=108 },
    @{ folder='mipmap-hdpi'; launcher=72; fg=162 },
    @{ folder='mipmap-xhdpi'; launcher=96; fg=216 },
    @{ folder='mipmap-xxhdpi'; launcher=144; fg=324 },
    @{ folder='mipmap-xxxhdpi'; launcher=192; fg=432 }
)
foreach ($m in $mipmaps) {
    $folder = Join-Path $root ('native\android-res\' + $m.folder)
    foreach ($name in @('ic_launcher.png','ic_launcher_round.png')) { Save-Logo $light (Join-Path $folder $name) $m.launcher }
    Save-Logo $light (Join-Path $folder 'ic_launcher_foreground.png') $m.fg
    $androidFolder = Join-Path $root ('android\app\src\main\res\' + $m.folder)
    if (Test-Path $androidFolder) {
        foreach ($name in @('ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png')) {
            Copy-Item -LiteralPath (Join-Path $folder $name) -Destination (Join-Path $androidFolder $name) -Force
        }
    }
}

# Keep the supplied mark centered over the existing white launch screen.
$splashes = @(
    @{ folder='drawable'; w=480; h=320 },
    @{ folder='drawable-land-hdpi'; w=800; h=480 },
    @{ folder='drawable-land-mdpi'; w=480; h=320 },
    @{ folder='drawable-land-xhdpi'; w=1280; h=720 },
    @{ folder='drawable-land-xxhdpi'; w=1600; h=960 },
    @{ folder='drawable-land-xxxhdpi'; w=1920; h=1280 },
    @{ folder='drawable-port-hdpi'; w=480; h=800 },
    @{ folder='drawable-port-mdpi'; w=320; h=480 },
    @{ folder='drawable-port-xhdpi'; w=720; h=1280 },
    @{ folder='drawable-port-xxhdpi'; w=960; h=1600 },
    @{ folder='drawable-port-xxxhdpi'; w=1280; h=1920 }
)
foreach ($s in $splashes) {
    $path = Join-Path $root ('native\android-res\' + $s.folder + '\splash.png')
    $bitmap = [System.Drawing.Bitmap]::new($s.w,$s.h,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bitmap)
    $g.Clear([System.Drawing.Color]::White)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $logoSize = [int]([Math]::Min($s.w,$s.h) * 0.42)
    $g.DrawImage($light,[int](($s.w-$logoSize)/2),[int](($s.h-$logoSize)/2),$logoSize,$logoSize)
    $g.Dispose(); $bitmap.Save($path,[System.Drawing.Imaging.ImageFormat]::Png); $bitmap.Dispose()
    $androidPath = Join-Path $root ('android\app\src\main\res\' + $s.folder + '\splash.png')
    if (Test-Path (Split-Path -Parent $androidPath)) { Copy-Item -LiteralPath $path -Destination $androidPath -Force }
}

$www = Join-Path $root 'www'
if (Test-Path $www) {
    foreach ($name in @('icon-192.png','icon-512.png','icon-192-dark.png','icon-512-dark.png')) {
        Copy-Item -LiteralPath (Join-Path $root $name) -Destination (Join-Path $www $name) -Force
    }
}
$light.Dispose(); $dark.Dispose()
Write-Host 'Generated transparent light/dark logos and platform icons.'
