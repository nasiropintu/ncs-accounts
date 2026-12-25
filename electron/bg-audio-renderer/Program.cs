using DirectShowLib;
using System;
using System.Collections.Concurrent;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length < 1 || !File.Exists(args[0])) return 2;
        var startVolume = 80;
        if (args.Length > 1 && int.TryParse(args[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsedVolume))
            startVolume = Math.Clamp(parsedVolume, 0, 100);

        IGraphBuilder? graph = null;
        IMediaControl? control = null;
        IMediaSeeking? seeking = null;
        IBasicAudio? audio = null;
        IVideoWindow? video = null;
        var commands = new ConcurrentQueue<string>();
        var stop = false;

        try
        {
            graph = (IGraphBuilder)new FilterGraph();
            DsError.ThrowExceptionForHR(graph.RenderFile(args[0], null));
            control = (IMediaControl)graph;
            seeking = (IMediaSeeking)graph;
            try { audio = (IBasicAudio)graph; } catch { audio = null; }
            try
            {
                video = (IVideoWindow)graph;
                video.put_Visible(OABool.False);
                video.put_Owner(IntPtr.Zero);
            }
            catch { video = null; }

            ApplyVolume(audio, startVolume);
            DsError.ThrowExceptionForHR(control.Run());
            Console.WriteLine("READY");
            Console.Out.Flush();

            _ = Task.Run(() =>
            {
                string? line;
                while ((line = Console.ReadLine()) is not null) commands.Enqueue(line);
                commands.Enqueue("STOP");
            });

            while (!stop)
            {
                while (commands.TryDequeue(out var command))
                {
                    if (string.Equals(command, "STOP", StringComparison.OrdinalIgnoreCase))
                    {
                        stop = true;
                        break;
                    }
                    if (int.TryParse(command, NumberStyles.Integer, CultureInfo.InvariantCulture, out var value))
                        ApplyVolume(audio, Math.Clamp(value, 0, 100));
                }

                if (stop) break;
                try
                {
                    if (seeking is not null && seeking.GetDuration(out var duration) == 0 && duration > 0 &&
                        seeking.GetCurrentPosition(out var position) == 0 && position >= duration - 3_000_000)
                    {
                        var start = 0L;
                        seeking.SetPositions(start, AMSeekingSeekingFlags.AbsolutePositioning, 0, AMSeekingSeekingFlags.NoPositioning);
                        control.Run();
                    }
                }
                catch { }
                Thread.Sleep(180);
            }

            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
        finally
        {
            try { control?.Stop(); } catch { }
            Release(video);
            Release(audio);
            Release(seeking);
            Release(control);
            Release(graph);
        }
    }

    private static void ApplyVolume(IBasicAudio? audio, int percent)
    {
        if (audio is null) return;
        var db = percent <= 0 ? -10_000 : (int)Math.Round(2_000 * Math.Log10(percent / 100.0));
        try { audio.put_Volume(Math.Clamp(db, -10_000, 0)); } catch { }
    }

    private static void Release(object? value)
    {
        if (value is not null && Marshal.IsComObject(value))
        {
            try { Marshal.FinalReleaseComObject(value); } catch { }
        }
    }
}
