using NAudio.CoreAudioApi;
using NAudio.CoreAudioApi.Interfaces;
using System.Diagnostics;

var ignorePid = 0;
var ignoreProcess = "";
for (var i = 0; i < args.Length - 1; i++)
{
    if (args[i] == "--ignore-pid") int.TryParse(args[i + 1], out ignorePid);
    if (args[i] == "--ignore-process") ignoreProcess = args[i + 1];
}

using var enumerator = new MMDeviceEnumerator();
var last = false;
while (true)
{
    var active = false;
    try
    {
        var devices = enumerator.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active);
        for (var d = 0; d < devices.Count && !active; d++)
        {
            using var device = devices[d];
            var sessions = device.AudioSessionManager.Sessions;
            for (var i = 0; i < sessions.Count; i++)
            {
                using var session = sessions[i];
                var processId = session.GetProcessID;
                var ignoredName = false;
                if (processId != 0 && !string.IsNullOrWhiteSpace(ignoreProcess))
                {
                    try
                    {
                        using var process = Process.GetProcessById((int)processId);
                        ignoredName = string.Equals(process.ProcessName, ignoreProcess, StringComparison.OrdinalIgnoreCase);
                    }
                    catch { }
                }
                if (session.State == AudioSessionState.AudioSessionStateActive &&
                    processId != 0 && processId != (uint)ignorePid && !ignoredName)
                {
                    active = true;
                    break;
                }
            }
        }
    }
    catch
    {
        active = false;
    }

    if (active != last)
    {
        Console.WriteLine(active ? "1" : "0");
        Console.Out.Flush();
        last = active;
    }
    Thread.Sleep(400);
}
