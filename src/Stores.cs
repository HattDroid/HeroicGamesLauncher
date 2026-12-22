using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Her
{
    class Login
    {
        public string Url;
        public object Session;

        // Accepts the bare code, the full redirect address, or the JSON page Epic shows.
        public static string ExtractCode(string input)
        {
            input = (input ?? "").Trim();
            var json = Regex.Match(input, "authorizationCode\"\\s*:\\s*\"([^\"]+)\"");
            if (json.Success) return json.Groups[1].Value;

            var url = Regex.Match(input, @"[?&](?:openid\.oa2\.authorization_code|code)=([^&\s""]+)");
            var code = url.Success ? Uri.UnescapeDataString(url.Groups[1].Value) : input;
            if (!Regex.IsMatch(code, @"^[\w\-.~%+/=]+$"))
                throw new Exception("No login code found in the pasted text.");
            return code;
        }
    }

    abstract class Store
    {
        public abstract string Name { get; }
        public abstract Task<Login> BeginLogin();
        public abstract Task EndLogin(Login login, string code);
        public abstract Task Logout();

        // Returns null when nobody is logged in.
        public abstract Task<List<Game>> Library();
        public abstract void LoadInstalled(List<Game> games, string oldBase);

        public abstract Task Install(Game game, string dir, CancellationToken cancel, IProgress<string> progress);
        public abstract Task Update(Game game, CancellationToken cancel, IProgress<string> progress);
        public abstract Task Repair(Game game, CancellationToken cancel, IProgress<string> progress);
        public abstract Task Import(Game game, string folder);
        public abstract Task Uninstall(Game game);
        public abstract Task Launch(Game game, bool offline);

        protected Game Entry(string id, string title)
        {
            return new Game { Store = Name, Id = id, Title = string.IsNullOrWhiteSpace(title) ? id : title.Trim() };
        }
    }

    class Epic : Store
    {
        static readonly string InstalledFile = Path.Combine(Paths.Legendary, "installed.json");

        public override string Name { get { return "Epic"; } }

        public override Task<Login> BeginLogin()
        {
            return Task.FromResult(new Login { Url = "https://legendary.gl/epiclogin" });
        }

        public override async Task EndLogin(Login login, string code)
        {
            var result = (await Tool.Run("legendary", new[] { "auth", "--code=" + code })).Check();
            if (result.Err.Contains("ERROR")) throw new Exception(result.Tail());
        }

        public override async Task Logout()
        {
            (await Tool.Run("legendary", new[] { "auth", "--delete" })).Check();
        }

        public override async Task<List<Game>> Library()
        {
            if (!File.Exists(Path.Combine(Paths.Legendary, "user.json"))) return null;
            var result = (await Tool.Run("legendary", new[] { "list", "--json" })).Check();
            var json = Json.FromOutput(result.Out) as object[];
            if (json == null) throw new Exception("Epic returned no library.\n" + result.Tail());
            return json.Select(g => Entry(Json.Str(g, "app_name"), Json.Str(g, "app_title"))).ToList();
        }

        public override void LoadInstalled(List<Game> games, string oldBase)
        {
            var installed = File.Exists(InstalledFile)
                ? Json.Parse(File.ReadAllText(InstalledFile)) as Dictionary<string, object>
                : null;
            var changed = false;

            if (installed != null)
            {
                foreach (var entry in installed.Values.OfType<Dictionary<string, object>>())
                {
                    foreach (var key in new[] { "install_path", "manifest_path", "save_path" })
                    {
                        var before = Json.Str(entry, key);
                        var after = Paths.Relocate(before, oldBase);
                        if (before == after) continue;
                        entry[key] = after;
                        changed = true;
                    }
                }
                if (changed) Json.Save(InstalledFile, installed);
            }

            foreach (var game in games.Where(g => g.Store == Name))
                game.Path = Json.Str(Json.Get(installed, game.Id), "install_path");
        }

        public override async Task Install(Game game, string dir, CancellationToken cancel, IProgress<string> progress)
        {
            (await Tool.Run("legendary", new[] { "-y", "install", game.Id, "--base-path", dir, "--skip-sdl" }, cancel, progress)).Check();
        }

        public override async Task Update(Game game, CancellationToken cancel, IProgress<string> progress)
        {
            (await Tool.Run("legendary", new[] { "-y", "update", game.Id, "--skip-sdl" }, cancel, progress)).Check();
        }

        public override async Task Repair(Game game, CancellationToken cancel, IProgress<string> progress)
        {
            (await Tool.Run("legendary", new[] { "-y", "repair", game.Id, "--skip-sdl" }, cancel, progress)).Check();
        }

        public override async Task Import(Game game, string folder)
        {
            (await Tool.Run("legendary", new[] { "-y", "import", game.Id, folder })).Check();
        }

        public override async Task Uninstall(Game game)
        {
            (await Tool.Run("legendary", new[] { "-y", "uninstall", game.Id })).Check();
        }

        public override Task Launch(Game game, bool offline)
        {
            var args = new List<string> { "launch", game.Id };
            if (offline) args.Add("--offline");
            return Tool.Launch("legendary", args.ToArray(), args.Concat(new[] { "--dry-run" }).ToArray());
        }
    }

    class Gog : Store
    {
        public override string Name { get { return "GOG"; } }

        static Task<ToolResult> Run(CancellationToken cancel, IProgress<string> progress, params string[] args)
        {
            return Tool.Run("gogdl", new[] { "--auth-config-path", Paths.GogAuth }.Concat(args).ToArray(), cancel, progress);
        }

        static string InfoFile(Game game, string folder)
        {
            return Path.Combine(folder, "goggame-" + game.Id + ".info");
        }

        public override Task<Login> BeginLogin()
        {
            return Task.FromResult(new Login
            {
                Url = "https://auth.gog.com/auth?client_id=46899977096215655" +
                      "&redirect_uri=https%3A%2F%2Fembed.gog.com%2Fon_login_success%3Forigin%3Dclient" +
                      "&response_type=code&layout=galaxy"
            });
        }

        public override async Task EndLogin(Login login, string code)
        {
            var result = (await Run(CancellationToken.None, null, "auth", "--code=" + code)).Check();
            if (Json.Str(Json.FromOutput(result.Out), "access_token") == "")
                throw new Exception("GOG rejected the code. Codes expire quickly, try again.");
        }

        public override Task Logout()
        {
            if (File.Exists(Paths.GogAuth)) File.Delete(Paths.GogAuth);
            return Task.FromResult(0);
        }

        public override async Task<List<Game>> Library()
        {
            if (!File.Exists(Paths.GogAuth)) return null;
            var auth = (await Run(CancellationToken.None, null, "auth")).Check();
            var token = Json.Str(Json.FromOutput(auth.Out), "access_token");
            if (token == "") throw new Exception("The GOG login expired. Log in again.");

            var games = new List<Game>();
            using (var web = new WebClient { Encoding = Encoding.UTF8 })
            {
                for (int page = 1, pages = 1; page <= pages; page++)
                {
                    web.Headers[HttpRequestHeader.Authorization] = "Bearer " + token;
                    var data = Json.Parse(await web.DownloadStringTaskAsync(
                        "https://embed.gog.com/account/getFilteredProducts?mediaType=1&page=" + page));
                    int.TryParse(Json.Str(data, "totalPages"), out pages);
                    games.AddRange(Json.List(Json.Get(data, "products"))
                        .Where(p => Json.Str(Json.Get(p, "worksOn"), "Windows") != "False")
                        .Select(p => Entry(Json.Str(p, "id"), Json.Str(p, "title"))));
                }
            }
            return games;
        }

        // GOG has no install registry of its own, the paths live in state.json.
        public override void LoadInstalled(List<Game> games, string oldBase) { }

        string[] ContentArgs(string command, Game game, string path)
        {
            return new[]
            {
                command, game.Id, "--platform", "windows", "--path", path,
                "--support", Path.Combine(Paths.Gogdl, "support", game.Id),
                "--lang", "en-US", "--with-dlcs"
            };
        }

        public override async Task Install(Game game, string dir, CancellationToken cancel, IProgress<string> progress)
        {
            var info = (await Run(cancel, null, "info", game.Id, "--platform", "windows", "--lang", "en-US")).Check();
            var folder = Json.Str(Json.FromOutput(info.Out), "folder_name");
            if (folder == "") throw new Exception("GOG returned no install folder for this game.\n" + info.Tail());

            (await Run(cancel, progress, ContentArgs("download", game, dir))).Check();
            var path = Path.Combine(dir, folder);
            if (!Directory.Exists(path)) throw new Exception("The download finished but this folder is missing: " + path);
            game.Path = path;
        }

        public override async Task Update(Game game, CancellationToken cancel, IProgress<string> progress)
        {
            (await Run(cancel, progress, ContentArgs("update", game, game.Path))).Check();
        }

        public override async Task Repair(Game game, CancellationToken cancel, IProgress<string> progress)
        {
            (await Run(cancel, progress, ContentArgs("repair", game, game.Path))).Check();
        }

        public override Task Import(Game game, string folder)
        {
            if (!File.Exists(InfoFile(game, folder)))
                throw new Exception("This folder does not contain " + Path.GetFileName(InfoFile(game, folder)) + ".");
            game.Path = folder;
            return Task.FromResult(0);
        }

        public override async Task Uninstall(Game game)
        {
            var path = game.Path;
            if (Directory.Exists(path))
            {
                var uninstaller = Path.Combine(path, "unins000.exe");
                if (File.Exists(uninstaller))
                {
                    using (var process = Process.Start(new ProcessStartInfo(uninstaller) { UseShellExecute = true }))
                        if (process != null) await Task.Run(() => process.WaitForExit());
                    if (File.Exists(uninstaller)) throw new Exception("The GOG uninstaller did not finish.");
                }
                else
                {
                    // Never delete a folder that is not provably this game.
                    if (!File.Exists(InfoFile(game, path)))
                        throw new Exception("Not deleted, no GOG game data found in: " + path);
                    await Task.Run(() => Directory.Delete(path, true));
                }
            }
            game.Path = null;
        }

        public override Task Launch(Game game, bool offline)
        {
            var file = InfoFile(game, game.Path);
            if (!File.Exists(file)) throw new FileNotFoundException("File not found: " + file);

            var tasks = Json.List(Json.Get(Json.Parse(File.ReadAllText(file)), "playTasks"));
            var task = tasks.FirstOrDefault(t => Json.Str(t, "isPrimary") == "True") ??
                       tasks.FirstOrDefault(t => Json.Str(t, "path") != "");
            if (task == null || Json.Str(task, "path") == "") throw new Exception("GOG lists no program to start for this game.");

            Shell.Start(
                Path.GetFullPath(Path.Combine(game.Path, Json.Str(task, "path"))),
                Json.Str(task, "arguments"),
                Path.GetFullPath(Path.Combine(game.Path, Json.Str(task, "workingDir"))));
            return Task.FromResult(0);
        }
    }

    class Amazon : Store
    {
        static readonly string InstalledFile = Path.Combine(Paths.Nile, "nile", "installed.json");

        public override string Name { get { return "Amazon"; } }

        public override async Task<Login> BeginLogin()
        {
            var result = (await Tool.Run("nile", new[] { "auth", "--login", "--non-interactive" })).Check();
            var session = Json.FromOutput(result.Out);
            var url = Json.Str(session, "url");
            if (url == "") throw new Exception("Amazon login could not start. Already logged in?\n" + result.Tail());
            return new Login { Url = url, Session = session };
        }

        public override async Task EndLogin(Login login, string code)
        {
            (await Tool.Run("nile", new[]
            {
                "register", "--code=" + code,
                "--client-id=" + Json.Str(login.Session, "client_id"),
                "--code-verifier=" + Json.Str(login.Session, "code_verifier"),
                "--serial=" + Json.Str(login.Session, "serial")
            })).Check();
            if (!await LoggedIn()) throw new Exception("Amazon rejected the code. Try again.");
        }

        static async Task<bool> LoggedIn()
        {
            var status = await Tool.Run("nile", new[] { "auth", "--status" });
            return Json.Str(Json.FromOutput(status.Out), "LoggedIn") == "True";
        }

        public override async Task Logout()
        {
            (await Tool.Run("nile", new[] { "auth", "--logout" })).Check();
        }

        public override async Task<List<Game>> Library()
        {
            if (!await LoggedIn()) return null;
            (await Tool.Run("nile", new[] { "library", "sync" })).Check();
            var result = (await Tool.Run("nile", new[] { "library", "list", "--json" })).Check();
            var json = Json.FromOutput(result.Out) as object[];
            if (json == null) throw new Exception("Amazon returned no library.\n" + result.Tail());
            return json.Select(g => Json.Get(g, "product"))
                .Select(p => Entry(Json.Str(p, "id"), Json.Str(p, "title"))).ToList();
        }

        public override void LoadInstalled(List<Game> games, string oldBase)
        {
            var installed = File.Exists(InstalledFile)
                ? Json.List(Json.Parse(File.ReadAllText(InstalledFile)))
                : new object[0];
            var changed = false;

            foreach (var entry in installed.OfType<Dictionary<string, object>>())
            {
                var before = Json.Str(entry, "path");
                var after = Paths.Relocate(before, oldBase);
                if (before == after) continue;
                entry["path"] = after;
                changed = true;
            }
            if (changed) Json.Save(InstalledFile, installed);

            foreach (var game in games.Where(g => g.Store == Name))
                game.Path = Json.Str(installed.FirstOrDefault(e => Json.Str(e, "id") == game.Id), "path");
        }

        public override async Task Install(Game game, string dir, CancellationToken cancel, IProgress<string> progress)
        {
            (await Tool.Run("nile", new[] { "install", game.Id, "--base-path", dir }, cancel, progress)).Check();
        }

        public override async Task Update(Game game, CancellationToken cancel, IProgress<string> progress)
        {
            (await Tool.Run("nile", new[] { "update", game.Id }, cancel, progress)).Check();
        }

        public override async Task Repair(Game game, CancellationToken cancel, IProgress<string> progress)
        {
            (await Tool.Run("nile", new[] { "verify", game.Id }, cancel, progress)).Check();
        }

        public override async Task Import(Game game, string folder)
        {
            (await Tool.Run("nile", new[] { "import", game.Id, "--path", folder })).Check();
        }

        public override async Task Uninstall(Game game)
        {
            (await Tool.Run("nile", new[] { "uninstall", game.Id })).Check();
        }

        public override Task Launch(Game game, bool offline)
        {
            return Tool.Launch("nile", new[] { "launch", game.Id }, new[] { "launch", game.Id, "--json" });
        }
    }
}
