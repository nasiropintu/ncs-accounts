# Rebuild app icons from the normalized transparent logo master.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$lightPath = Join-Path $root 'branding\app-logo-light.png'
$darkPath = Join-Path $root 'branding\app-logo-dark.png'
if (!(Test-Path $lightPath)) { throw 'Missing branding/app-logo-light.png.' }

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public static class NcsIconTools {
    private static readonly Color Navy = Color.FromArgb(15, 23, 42);
    private static bool IsWhiteExterior(Color c) {
        int min = Math.Min(c.R, Math.Min(c.G, c.B));
        int max = Math.Max(c.R, Math.Max(c.G, c.B));
        return c.A > 0 && min >= 150 && max - min <= 78;
    }
    private static bool IsNavy(Color c) {
        return c.A > 0 && c.R < 105 && c.G < 112 && c.B < 148;
    }
    private static Bitmap Copy(Bitmap source) {
        Bitmap result = new Bitmap(source.Width, source.Height, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(result)) {
            g.CompositingMode = CompositingMode.SourceCopy;
            g.DrawImage(source, 0, 0, source.Width, source.Height);
        }
        return result;
    }
    private static Rectangle AlphaBounds(Bitmap image) {
        int left = image.Width, top = image.Height, right = -1, bottom = -1;
        for (int y = 0; y < image.Height; y++) for (int x = 0; x < image.Width; x++) {
            if (image.GetPixel(x, y).A == 0) continue;
            if (x < left) left = x; if (x > right) right = x;
            if (y < top) top = y; if (y > bottom) bottom = y;
        }
        return right < left ? Rectangle.Empty : Rectangle.FromLTRB(left, top, right + 1, bottom + 1);
    }
    public static bool IsNormalized(string path) {
        using (Bitmap loaded = new Bitmap(path)) {
            Rectangle bounds = AlphaBounds(loaded);
            if (loaded.GetPixel(0, 0).A != 0 || bounds.Width == 0 || Math.Abs(bounds.Width / (double)loaded.Width - 0.94) >= 0.012) return false;
            for (int y = 410; y <= 418; y++) for (int x = 244; x <= 265; x++) if (loaded.GetPixel(x, y).A != 0) return false;
            return true;
        }
    }
    private static void RemoveExterior(Bitmap image) {
        int w = image.Width, h = image.Height;
        bool[] seen = new bool[w * h];
        int[] queue = new int[w * h];
        int head = 0, tail = 0;
        Action<int,int> add = (x, y) => {
            if (x < 0 || y < 0 || x >= w || y >= h) return;
            int index = y * w + x;
            if (seen[index] || !IsWhiteExterior(image.GetPixel(x, y))) return;
            seen[index] = true; queue[tail++] = index;
        };
        for (int x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
        for (int y = 0; y < h; y++) { add(0, y); add(w - 1, y); }
        while (head < tail) {
            int index = queue[head++], x = index % w, y = index / w;
            add(x - 1, y); add(x + 1, y); add(x, y - 1); add(x, y + 1);
        }
        for (int i = 0; i < tail; i++) {
            int index = queue[i]; image.SetPixel(index % w, index / w, Color.Transparent);
        }
        // Recover the antialiased outer monitor edge from its white-matted pixels.
        bool[] frontier = new bool[w * h];
        for (int i = 0; i < tail; i++) {
            int index = queue[i], x = index % w, y = index / w;
            int[] near = { index - 1, index + 1, index - w, index + w };
            foreach (int j in near) {
                if (j < 0 || j >= w * h || frontier[j] || seen[j]) continue;
                int nx = j % w, ny = j / w;
                if (Math.Abs(nx - x) + Math.Abs(ny - y) != 1) continue;
                Color c = image.GetPixel(nx, ny);
                if (c.A == 0) continue;
                double ar = (255.0 - c.R) / (255.0 - Navy.R);
                double ag = (255.0 - c.G) / (255.0 - Navy.G);
                double ab = (255.0 - c.B) / (255.0 - Navy.B);
                double lo = Math.Min(ar, Math.Min(ag, ab)), hi = Math.Max(ar, Math.Max(ag, ab));
                if (lo >= 0.04 && hi <= 0.98 && hi - lo <= 0.16) {
                    int alpha = (int)Math.Round(Math.Max(0, Math.Min(1, (ar + ag + ab) / 3.0)) * 255);
                    image.SetPixel(nx, ny, Color.FromArgb(alpha, Navy.R, Navy.G, Navy.B));
                    frontier[j] = true;
                }
            }
        }
    }
    public static Bitmap NormalizeMaster(string path) {
        using (Bitmap loaded = new Bitmap(path)) {
            if (IsNormalized(path)) return (Bitmap)loaded.Clone();
            Bitmap image = Copy(loaded);
            if (image.GetPixel(0, 0).A != 0) RemoveExterior(image);
            Rectangle bounds = AlphaBounds(image);
            if (bounds.IsEmpty) { image.Dispose(); throw new InvalidOperationException("The logo master has no visible artwork."); }
            int targetWidth = (int)Math.Round(image.Width * 0.94, MidpointRounding.AwayFromZero);
            int targetHeight = (int)Math.Round(bounds.Height * targetWidth / (double)bounds.Width, MidpointRounding.AwayFromZero);
            Bitmap result = new Bitmap(image.Width, image.Height, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(result)) {
                g.Clear(Color.Transparent);
                g.CompositingMode = CompositingMode.SourceCopy;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                int x = (result.Width - targetWidth) / 2, y = (result.Height - targetHeight) / 2;
                g.DrawImage(image, new Rectangle(x, y, targetWidth, targetHeight), bounds, GraphicsUnit.Pixel);
            }
            image.Dispose();
            return result;
        }
    }
    public static void ClearStandGap(Bitmap image) {
        // This white notch is enclosed by the monitor frame, so an exterior flood-fill cannot reach it.
        for (int y = 410; y <= 418; y++) for (int x = 244; x <= 265; x++) {
            Color c = image.GetPixel(x, y);
            if (c.A > 0 && c.R >= 220 && c.G >= 220 && c.B >= 220) image.SetPixel(x, y, Color.Transparent);
        }
    }
    public static Bitmap RecolorMonitor(Bitmap master) {
        Bitmap image = Copy(master);
        for (int y = 0; y < image.Height; y++) for (int x = 0; x < image.Width; x++) {
            // The ID card and person stay navy; all remaining navy artwork belongs to the monitor and stand.
            if (x >= 100 && x <= 312 && y >= 114 && y <= 356) continue;
            // Keep the teal chart bars and their antialiased edges untouched.
            if (x >= 330 && x <= 420 && y >= 180 && y <= 350) continue;
            Color old = image.GetPixel(x,y);
            if (IsNavy(old)) image.SetPixel(x,y,Color.FromArgb(old.A,241,245,249));
        }
        return image;
    }
    public static Bitmap Render(Bitmap master, int size, double percent, string background) {
        Bitmap result = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(result)) {
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.Clear(background == "white" ? Color.White : Color.Transparent);
            float inset = size * (1f - (float)percent) / 2f;
            float artSize = size * (float)percent;
            if (background == "rounded-square" || background == "circle") {
                using (SolidBrush brush = new SolidBrush(Color.White)) {
                    if (background == "circle") g.FillEllipse(brush, 0, 0, size - 1, size - 1);
                    else {
                        float radius = size * 0.18f;
                        using (GraphicsPath path = new GraphicsPath()) {
                            path.AddArc(0, 0, radius * 2, radius * 2, 180, 90);
                            path.AddArc(size - radius * 2, 0, radius * 2, radius * 2, 270, 90);
                            path.AddArc(size - radius * 2, size - radius * 2, radius * 2, radius * 2, 0, 90);
                            path.AddArc(0, size - radius * 2, radius * 2, radius * 2, 90, 90);
                            path.CloseFigure(); g.FillPath(brush, path);
                        }
                    }
                }
            }
            g.DrawImage(master, new RectangleF(inset, inset, artSize, artSize), new RectangleF(0, 0, master.Width, master.Height), GraphicsUnit.Pixel);
        }
        return result;
    }
}
'@ -ReferencedAssemblies @([System.Drawing.Bitmap].Assembly.Location)

function Save-Png {
    param([System.Drawing.Bitmap]$Image,[string]$Path)
    $folder = Split-Path -Parent $Path
    if (!(Test-Path $folder)) { New-Item -ItemType Directory -Path $folder -Force | Out-Null }
    $Image.Save($Path,[System.Drawing.Imaging.ImageFormat]::Png)
}
function Save-RenderedPng {
    param([System.Drawing.Bitmap]$Master,[string]$Path,[int]$Size,[double]$Percent,[string]$Background)
    $image = [NcsIconTools]::Render($Master,$Size,$Percent,$Background)
    try { Save-Png $image $Path } finally { $image.Dispose() }
}

$writeLightMaster = -not [NcsIconTools]::IsNormalized($lightPath)
$light = [NcsIconTools]::NormalizeMaster($lightPath)
try {
    [NcsIconTools]::ClearStandGap($light)
    $dark = [NcsIconTools]::RecolorMonitor($light)
    try {
        if ($writeLightMaster) { Save-Png $light $lightPath }
        Save-Png $dark $darkPath

        # Web icons and logo marks use the complete transparent master canvas.
        Save-RenderedPng $light (Join-Path $root 'icon-512.png') 512 1.0 'transparent'
        Save-RenderedPng $light (Join-Path $root 'icon-192.png') 192 1.0 'transparent'
        Save-RenderedPng $dark (Join-Path $root 'icon-512-dark.png') 512 1.0 'transparent'
        Save-RenderedPng $dark (Join-Path $root 'icon-192-dark.png') 192 1.0 'transparent'
        Save-RenderedPng $light (Join-Path $root 'logo-icon-black.png') 512 1.0 'transparent'
        Save-RenderedPng $dark (Join-Path $root 'logo-icon-white.png') 512 1.0 'transparent'

        # Desktop and Android launcher icons use white rounded-square masks.
        Save-RenderedPng $light (Join-Path $root 'build\icon.png') 512 0.84 'rounded-square'
        Save-RenderedPng $light (Join-Path $root 'icon-maskable-512.png') 512 0.696 'white'
        $icoEntries = @()
        foreach ($size in @(256,192,128,96,64,48,32,24,16)) {
            $frame = [NcsIconTools]::Render($light,$size,0.84,'rounded-square')
            $stream = [System.IO.MemoryStream]::new()
            try { $frame.Save($stream,[System.Drawing.Imaging.ImageFormat]::Png); $icoEntries += ,([pscustomobject]@{Size=$size;Bytes=$stream.ToArray()}) }
            finally { $stream.Dispose(); $frame.Dispose() }
        }
        $icoPath = Join-Path $root 'build\icon.ico'
        $file = [System.IO.File]::Create($icoPath)
        try {
            $writer = [System.IO.BinaryWriter]::new($file)
            try {
                $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$icoEntries.Count)
                $offset = 6 + 16 * $icoEntries.Count
                foreach ($entry in $icoEntries) {
                    $dimension = if ($entry.Size -eq 256) { [byte]0 } else { [byte]$entry.Size }
                    $writer.Write($dimension); $writer.Write($dimension); $writer.Write([byte]0); $writer.Write([byte]0)
                    $writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$entry.Bytes.Length); $writer.Write([uint32]$offset)
                    $offset += $entry.Bytes.Length
                }
                foreach ($entry in $icoEntries) { $writer.Write($entry.Bytes) }
            } finally { $writer.Dispose() }
        } finally { $file.Dispose() }

        $mipmaps = @(
            @{ folder='mipmap-mdpi'; canvas=108; launcher=48 },
            @{ folder='mipmap-hdpi'; canvas=162; launcher=72 },
            @{ folder='mipmap-xhdpi'; canvas=216; launcher=96 },
            @{ folder='mipmap-xxhdpi'; canvas=324; launcher=144 },
            @{ folder='mipmap-xxxhdpi'; canvas=432; launcher=192 }
        )
        foreach ($m in $mipmaps) {
            $folder = Join-Path $root ('native\android-res\' + $m.folder)
            Save-RenderedPng $light (Join-Path $folder 'ic_launcher_foreground.png') $m.canvas 0.526 'transparent'
            Save-RenderedPng $light (Join-Path $folder 'ic_launcher.png') $m.launcher 0.84 'rounded-square'
            Save-RenderedPng $light (Join-Path $folder 'ic_launcher_round.png') $m.launcher 0.82 'circle'
            $androidFolder = Join-Path $root ('android\app\src\main\res\' + $m.folder)
            if (Test-Path $androidFolder) {
                foreach ($name in @('ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png')) {
                    Copy-Item -LiteralPath (Join-Path $folder $name) -Destination (Join-Path $androidFolder $name) -Force
                }
            }
        }

        $www = Join-Path $root 'www'
        if (Test-Path $www) {
            foreach ($name in @('icon-192.png','icon-512.png','icon-192-dark.png','icon-512-dark.png','icon-maskable-512.png','logo-icon-black.png','logo-icon-white.png')) {
                Copy-Item -LiteralPath (Join-Path $root $name) -Destination (Join-Path $www $name) -Force
            }
        }
    } finally { $dark.Dispose() }
} finally { $light.Dispose() }
Write-Host 'Generated transparent logo masters and web, Android, and Windows icons.'
