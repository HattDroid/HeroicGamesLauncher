// The Zero.exe people start. It opens the launcher in zero_files, so that an
// update only replaces two things and never touches the data folder.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Zero Game Launcher")]
[assembly: AssemblyProduct("Zero Game Launcher")]

static class Starter
{
    static int Main(string[] args)
    {
        try
        {
            string exe = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "zero_files", "Zero.exe");
            if (!File.Exists(exe))
                throw new FileNotFoundException("The zero_files folder is missing. Unzip Zero.exe and zero_files into the same folder.");

            ProcessStartInfo info = new ProcessStartInfo(exe, Arguments());
            info.UseShellExecute = false;
            using (Process zero = Process.Start(info))
            {
                // Steam and shortcuts follow this program while a game runs
                if (args.Length == 0) return 0;
                zero.WaitForExit();
                return zero.ExitCode;
            }
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Zero", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    // As they were typed, quotes included
    static string Arguments()
    {
        string line = Environment.CommandLine;
        int end = line.StartsWith("\"") ? line.IndexOf('"', 1) + 1 : line.IndexOf(' ');
        return end > 0 ? line.Substring(end).TrimStart() : "";
    }
}
