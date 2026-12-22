using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Her
{
    // Everything written by the app or its helpers stays below Base.
    static class Paths
    {
        // Keeps its trailing separator, so an exe in a drive root also works.
        public static readonly string Base = AppDomain.CurrentDomain.BaseDirectory;
        public static readonly string Bin = Path.Combine(Base, "bin");
        public static readonly string Data = Path.Combine(Base, "data");
        public static readonly string Tmp = Path.Combine(Data, "tmp");
        public static readonly string Legendary = Path.Combine(Data, "legendary");
        public static readonly string Gogdl = Path.Combine(Data, "gogdl");
        public static readonly string GogAuth = Path.Combine(Gogdl, "auth.json");
        public static readonly string Nile = Path.Combine(Data, "nile");
        public static readonly string StateFile = Path.Combine(Data, "state.json");
        public static readonly string LogFile = Path.Combine(Data, "log.txt");

        public static void Prepare()
        {
            foreach (var dir in new[] { Data, Tmp, Legendary, Gogdl, Nile })
                Directory.CreateDirectory(dir);

            if (File.Exists(LogFile) && new FileInfo(LogFile).Length > 1024 * 1024)
                File.Delete(LogFile);

            // Helpers unpack here. Leftovers only exist after a crash or a cancel.
            foreach (var dir in Directory.GetDirectories(Tmp, "_MEI*"))
            {
                if (Directory.GetCreationTimeUtc(dir) > DateTime.UtcNow.AddDays(-1)) continue;
                try { Directory.Delete(dir, true); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        public static bool Exists(string path)
        {
            return File.Exists(path) || Directory.Exists(path);
        }

        // Finds a stored path again after the app folder moved or the drive letter changed.
        // A path that still works is never touched.
        public static string Relocate(string path, string oldBase)
        {
            if (string.IsNullOrEmpty(path) || Exists(path)) return path;
            var p = path.Replace('/', '\\');

            if (!string.IsNullOrEmpty(oldBase) && p.StartsWith(oldBase, StringComparison.OrdinalIgnoreCase))
            {
                var moved = Path.Combine(Base, p.Substring(oldBase.Length).TrimStart('\\'));
                if (Exists(moved)) return moved;
            }

            if (!Path.IsPathRooted(p)) return path;
            var rest = p.Substring(Path.GetPathRoot(p).Length).TrimStart('\\');
            var sameDrive = Path.Combine(Path.GetPathRoot(Base), rest);
            return Exists(sameDrive) ? sameDrive : path;
        }
    }

    static class Log
    {
        static readonly object Gate = new object();

        public static void Write(string text)
        {
            lock (Gate)
            {
                try { File.AppendAllText(Paths.LogFile, DateTime.Now.ToString("s") + " " + text + Environment.NewLine); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
    }

    static class Json
    {
        static JavaScriptSerializer New()
        {
            return new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 1000 };
        }

        public static object Parse(string text) { return New().DeserializeObject(text); }
        public static T Parse<T>(string text) { return New().Deserialize<T>(text); }
        public static string Dump(object value) { return New().Serialize(value); }

        // Helpers may print log lines around their single line of JSON.
        public static object FromOutput(string output)
        {
            foreach (var raw in output.Split('\n'))
            {
                var line = raw.Trim();
                if (!line.StartsWith("{") && !line.StartsWith("[")) continue;
                try { return Parse(line); }
                catch (ArgumentException) { }
                catch (InvalidOperationException) { }
            }
            return null;
        }

        public static object Get(object source, string key)
        {
            var dict = source as Dictionary<string, object>;
            object value;
            return dict != null && dict.TryGetValue(key, out value) ? value : null;
        }

        public static string Str(object source, string key)
        {
            var value = Get(source, key);
            return value == null ? "" : Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture);
        }

        public static object[] List(object source)
        {
            return source as object[] ?? new object[0];
        }

        // No moment without a complete file on disk, also on FAT and exFAT sticks.
        public static void Save(string file, object value)
        {
            var next = file + ".new";
            File.WriteAllText(next, Dump(value));
            if (File.Exists(file)) File.Delete(file);
            File.Move(next, file);
        }
    }

    public class Game
    {
        public string Store { get; set; }
        public string Id { get; set; }
        public string Title { get; set; }
        public string Path { get; set; }
        public string Args { get; set; }

        [ScriptIgnore]
        public bool Installed { get { return !string.IsNullOrEmpty(Path); } }
    }

    public class State
    {
        public string Base { get; set; }
        public string GamesDir { get; set; }
        public List<Game> Games { get; set; } = new List<Game>();

        public static State Load()
        {
            var file = Paths.StateFile;
            if (!File.Exists(file) && File.Exists(file + ".new")) File.Move(file + ".new", file);

            var state = File.Exists(file) ? Json.Parse<State>(File.ReadAllText(file)) : null;
            if (state == null) state = new State();
            if (state.Games == null) state.Games = new List<Game>();

            foreach (var game in state.Games) game.Path = Paths.Relocate(game.Path, state.Base);
            state.GamesDir = Paths.Relocate(state.GamesDir, state.Base);
            return state;
        }

        public void Save()
        {
            Base = Paths.Base;
            Json.Save(Paths.StateFile, this);
        }

        public string InstallDir()
        {
            var dir = string.IsNullOrEmpty(GamesDir) ? System.IO.Path.Combine(Paths.Base, "games") : GamesDir;
            Directory.CreateDirectory(dir);
            return dir;
        }
    }

    class ToolResult
    {
        public int Code;
        public string Out;
        public string Err;

        public ToolResult Check()
        {
            if (Code != 0) throw new Exception(Tail());
            return this;
        }

        public string Tail()
        {
            var lines = Err.Split('\n').Select(l => l.Trim()).Where(l => l.Length > 0).ToList();
            var tail = string.Join("\n", lines.Skip(Math.Max(0, lines.Count - 8)));
            return tail.Length > 0 ? tail : "The helper stopped with code " + Code + ".";
        }
    }

    static class Tool
    {
        static ProcessStartInfo Info(string name, string[] args)
        {
            var exe = Path.Combine(Paths.Bin, name + ".exe");
            if (!File.Exists(exe)) throw new FileNotFoundException("Missing helper: " + exe);

            var info = new ProcessStartInfo(exe, string.Join(" ", args.Select(Quote)))
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WorkingDirectory = Paths.Base
            };
            info.EnvironmentVariables["LEGENDARY_CONFIG_PATH"] = Paths.Legendary;
            info.EnvironmentVariables["GOGDL_CONFIG_PATH"] = Paths.Gogdl;
            info.EnvironmentVariables["NILE_CONFIG_PATH"] = Paths.Nile;
            info.EnvironmentVariables["TEMP"] = Paths.Tmp;
            info.EnvironmentVariables["TMP"] = Paths.Tmp;
            return info;
        }

        // stdout is never logged because auth commands print tokens there.
        public static async Task<ToolResult> Run(string name, string[] args,
            CancellationToken cancel = default(CancellationToken), IProgress<string> progress = null)
        {
            var info = Info(name, args);
            info.RedirectStandardInput = true;
            info.RedirectStandardOutput = true;
            info.RedirectStandardError = true;
            info.StandardOutputEncoding = Encoding.UTF8;
            info.StandardErrorEncoding = Encoding.UTF8;

            var stdout = new StringBuilder();
            var stderr = new StringBuilder();
            using (var process = new Process { StartInfo = info })
            {
                process.OutputDataReceived += (s, e) =>
                {
                    if (e.Data == null) return;
                    stdout.AppendLine(e.Data);
                    progress?.Report(e.Data);
                };
                process.ErrorDataReceived += (s, e) =>
                {
                    if (e.Data == null) return;
                    stderr.AppendLine(e.Data);
                    progress?.Report(e.Data);
                };

                process.Start();
                // An unexpected prompt fails at once instead of hanging forever.
                process.StandardInput.Close();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();

                using (cancel.Register(() => KillTree(process.Id)))
                    await Task.Run(() => process.WaitForExit());

                cancel.ThrowIfCancellationRequested();
                var result = new ToolResult { Code = process.ExitCode, Out = stdout.ToString(), Err = stderr.ToString() };
                if (result.Code != 0) Log.Write(name + " failed with code " + result.Code + "\n" + result.Tail());
                return result;
            }
        }

        // Output is not redirected here: the game would inherit the pipes.
        public static async Task Launch(string name, string[] args, string[] diagnose)
        {
            var clock = Stopwatch.StartNew();
            int code;
            using (var process = Process.Start(Info(name, args)))
            {
                await Task.Run(() => process.WaitForExit());
                code = process.ExitCode;
            }
            // After this long the exit code belongs to the game, not to a failed start.
            if (code == 0 || clock.Elapsed.TotalSeconds > 20) return;

            var result = await Run(name, diagnose);
            throw new Exception("The game did not start (code " + code + ").\n" + (result.Code != 0 ? result.Tail() : ""));
        }

        static void KillTree(int pid)
        {
            var exe = Path.Combine(Environment.SystemDirectory, "taskkill.exe");
            Process.Start(new ProcessStartInfo(exe, "/T /F /PID " + pid)
            {
                UseShellExecute = false,
                CreateNoWindow = true
            })?.Dispose();
        }

        public static string Quote(string arg)
        {
            if (arg.Length > 0 && !Regex.IsMatch(arg, "[\\s\"]")) return arg;
            var escaped = Regex.Replace(arg, "(\\\\*)\"", "$1$1\\\"");
            escaped = Regex.Replace(escaped, "(\\\\+)$", "$1$1");
            return "\"" + escaped + "\"";
        }
    }

    static class Shell
    {
        // Same as a double click in Explorer: exe, bat, cmd, lnk and url all work,
        // elevation prompts appear, and a failure throws instead of doing nothing.
        public static void Start(string file, string args = "", string workDir = null)
        {
            if (!File.Exists(file)) throw new FileNotFoundException("File not found: " + file);
            Log.Write("Launching " + file);
            Process.Start(new ProcessStartInfo(file, args ?? "")
            {
                UseShellExecute = true,
                WorkingDirectory = string.IsNullOrEmpty(workDir) ? Path.GetDirectoryName(file) : workDir
            })?.Dispose();
        }

        public static void OpenUrl(string url)
        {
            if (!url.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                throw new Exception("Refused to open: " + url);
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true })?.Dispose();
        }

        public static void OpenFolder(string dir)
        {
            if (!Directory.Exists(dir)) throw new DirectoryNotFoundException("Folder not found: " + dir);
            Process.Start(new ProcessStartInfo(dir) { UseShellExecute = true })?.Dispose();
        }
    }
}
