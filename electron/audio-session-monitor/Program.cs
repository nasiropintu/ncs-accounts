using NAudio.CoreAudioApi;
using NAudio.CoreAudioApi.Interfaces;

var ignorePid = 0;
for (var i = 0; i < args.Length - 1; i++)
{
    if (args[i] == "--ignore-pid") int.TryParse(args[i + 1], out ignorePid);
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
                if (session.State == AudioSessionState.AudioSessionStateActive &&
                    session.GetProcessID != 0 && session.GetProcessID != (uint)ignorePid)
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
