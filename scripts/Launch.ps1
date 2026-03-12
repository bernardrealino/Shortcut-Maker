param(
    [string]$AppsJson = "[]"
)

Add-Type @"
using System;
using System.Runtime.InteropServices;

public class WinAPI {
    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);
}
"@

Add-Type -AssemblyName System.Windows.Forms

function Get-MonitorBounds {
    param([int]$MonitorIndex)
    $screens = [System.Windows.Forms.Screen]::AllScreens
    if ($MonitorIndex -lt 1) { $MonitorIndex = 1 }
    if ($MonitorIndex -gt $screens.Count) { $MonitorIndex = $screens.Count }
    return $screens[$MonitorIndex - 1].Bounds
}

function Move-Window {
    param(
        [System.Diagnostics.Process]$Process,
        [int]$Monitor,
        [string]$Position
    )

    $hwnd = $Process.MainWindowHandle
    if ($hwnd -eq [IntPtr]::Zero) {
        # Try to find window by process ID
        $timeout = 10
        $elapsed = 0
        while ($hwnd -eq [IntPtr]::Zero -and $elapsed -lt $timeout) {
            Start-Sleep -Seconds 1
            $elapsed++
            $process = Get-Process -Id $Process.Id -ErrorAction SilentlyContinue
            if ($process) {
                $hwnd = $process.MainWindowHandle
            }
        }
        if ($hwnd -eq [IntPtr]::Zero) {
            Write-Host "  ⚠️  Could not find window handle for process: $($Process.Id)"
            return
        }
    }

    # Restore if minimized
    if ([WinAPI]::IsIconic($hwnd)) {
        [WinAPI]::ShowWindow($hwnd, 9) | Out-Null
    }

    $bounds = Get-MonitorBounds -MonitorIndex $Monitor
    $x = $bounds.X
    $y = $bounds.Y
    $w = $bounds.Width
    $h = $bounds.Height

    switch ($Position.ToLower()) {
        "left"         { $x = $bounds.X;              $w = $bounds.Width / 2 }
        "right"        { $x = $bounds.X + $bounds.Width / 2; $w = $bounds.Width / 2 }
        "top"          { $y = $bounds.Y;              $h = $bounds.Height / 2 }
        "bottom"       { $y = $bounds.Y + $bounds.Height / 2; $h = $bounds.Height / 2 }
        "top-left"     { $x = $bounds.X;              $y = $bounds.Y;              $w = $bounds.Width / 2; $h = $bounds.Height / 2 }
        "top-right"    { $x = $bounds.X + $bounds.Width / 2; $y = $bounds.Y;              $w = $bounds.Width / 2; $h = $bounds.Height / 2 }
        "bottom-left"  { $x = $bounds.X;              $y = $bounds.Y + $bounds.Height / 2; $w = $bounds.Width / 2; $h = $bounds.Height / 2 }
        "bottom-right" { $x = $bounds.X + $bounds.Width / 2; $y = $bounds.Y + $bounds.Height / 2; $w = $bounds.Width / 2; $h = $bounds.Height / 2 }
        default        { } # "full" - use default (full monitor)
    }

    # SWP_SHOWWINDOW = 0x0040
    [WinAPI]::SetWindowPos($hwnd, [IntPtr]::Zero, [int]$x, [int]$y, [int]$w, [int]$h, 0x0040) | Out-Null
    [WinAPI]::SetForegroundWindow($hwnd) | Out-Null
    Write-Host "  ✅ Window positioned at Monitor $Monitor [$Position] -> X:$([int]$x) Y:$([int]$y) W:$([int]$w) H:$([int]$h)"
}

# Parse JSON
$apps = $AppsJson | ConvertFrom-Json
Write-Host "🚀 Launching $($apps.Count) app(s)..."

foreach ($app in $apps) {
    $name    = $app.name
    $appPath = [System.Environment]::ExpandEnvironmentVariables($app.path)
    $args    = if ($app.args) { $app.args } else { "" }
    $monitor  = [int]$app.monitor
    $position = $app.position
    $delay    = if ($app.delay) { [int]$app.delay } else { 3000 }

    Write-Host "`n📦 Launching: $name"
    Write-Host "   Path: $appPath"
    Write-Host "   Monitor: $monitor | Position: $position | Delay: ${delay}ms"

    if (-not (Test-Path $appPath)) {
        Write-Host "  ❌ App not found at path: $appPath"
        continue
    }

    try {
        $startArgs = @{ FilePath = $appPath; PassThru = $true }
        if ($args -ne "") {
            $startArgs.ArgumentList = $args -split ' '
        }
        $proc = Start-Process @startArgs

        if ($proc) {
            Write-Host "  ⏳ Waiting ${delay}ms for app to load..."
            Start-Sleep -Milliseconds $delay
            Move-Window -Process $proc -Monitor $monitor -Position $position
        }
    } catch {
        Write-Host "  ❌ Error launching ${name}: $_"
    }
}

Write-Host "`n✨ All apps launched!"
