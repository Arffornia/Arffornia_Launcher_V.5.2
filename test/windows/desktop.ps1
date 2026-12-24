# Desktop side of the Windows first-run test: what a player sees outside the launcher page.
# Usage: powershell -File desktop.ps1 -Action <shot|resolution|scale|keys|click|watch|lock> [-Out f] [...]
param(
  [Parameter(Mandatory)][string]$Action,
  [string]$Out,
  [int]$X, [int]$Y,
  [string]$Keys,
  [string]$Root,
  [int]$HoldMs = 1500,
  [string]$Stop
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class Desk {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, int p, IntPtr v, uint f);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);

  // Logs every visible window the first time it is seen, fast enough to catch a console that flashes.
  public static void Watch(string file, string stop) {
    var seen = new HashSet<string>();
    while (!File.Exists(stop)) {
      EnumWindows((h, l) => {
        if (!IsWindowVisible(h)) return true;
        var title = new StringBuilder(256); GetWindowText(h, title, 256);
        var cls = new StringBuilder(256); GetClassName(h, cls, 256);
        uint pid; GetWindowThreadProcessId(h, out pid);
        RECT r; GetWindowRect(h, out r);
        if (r.R - r.L < 20 || r.B - r.T < 20 || !seen.Add(h + "|" + title)) return true;
        string name = "?";
        try { name = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { }
        File.AppendAllText(file, string.Format("{0:HH:mm:ss.fff} {1} [{2}] \"{3}\" {4},{5} {6}x{7}\r\n",
          DateTime.Now, name, cls, title, r.L, r.T, r.R - r.L, r.B - r.T));
        return true;
      }, IntPtr.Zero);
      Thread.Sleep(15);
    }
  }

  // Behaves like an antivirus that scans each new file: keeps it open without FILE_SHARE_DELETE,
  // so renaming, replacing or deleting it fails until the scan ends.
  public static void Lock(string root, string file, string stop, int holdMs) {
    var held = new ConcurrentDictionary<string, bool>();
    int count = 0;
    var w = new FileSystemWatcher(root) { IncludeSubdirectories = true, InternalBufferSize = 65536 };
    Action<string> grab = p => {
      var ext = Path.GetExtension(p).ToLowerInvariant();
      if (ext != ".part" && ext != ".download" && ext != ".jar" && ext != ".zip" && ext != ".exe" && ext != ".dll" && ext != ".tmp") return;
      if (!held.TryAdd(p, true)) return;
      ThreadPool.QueueUserWorkItem(_ => {
        try {
          using (new FileStream(p, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            Interlocked.Increment(ref count);
            Thread.Sleep(holdMs);
          }
        } catch { }
      });
    };
    w.Created += (s, e) => grab(e.FullPath);
    w.Renamed += (s, e) => grab(e.FullPath);
    w.EnableRaisingEvents = true;
    ThreadPool.SetMinThreads(256, 16);
    while (!File.Exists(stop)) { Thread.Sleep(500); File.WriteAllText(file, count + " files held for " + holdMs + " ms"); }
  }
}
'@
[void][Desk]::SetProcessDPIAware()

switch ($Action) {
  'shot' {
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
    "$($b.Width)x$($b.Height)"
  }
  'resolution' { Set-DisplayResolution -Width $X -Height $Y -Force }
  # X = steps from the recommended scale (1 = 125 %, 2 = 150 %): what the Settings app calls.
  'scale' { [Desk]::SystemParametersInfo(0x9F, $X, [IntPtr]::Zero, 1) }
  'keys' { [System.Windows.Forms.SendKeys]::SendWait($Keys) }
  'click' {
    [void][Desk]::SetCursorPos($X, $Y); Start-Sleep -Milliseconds 200
    [Desk]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80
    [Desk]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
  }
  'watch' { [Desk]::Watch($Out, $Stop) }
  'lock' { [Desk]::Lock($Root, $Out, $Stop, $HoldMs) }
}
