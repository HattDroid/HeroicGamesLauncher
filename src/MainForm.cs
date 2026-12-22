using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Her
{
    class MainForm : Form
    {
        const string Sideload = "Sideload";

        readonly Store[] stores = { new Epic(), new Gog(), new Amazon() };
        readonly State state;

        readonly ListView list = new ListView
        {
            Dock = DockStyle.Fill, View = View.Details, FullRowSelect = true,
            MultiSelect = false, HideSelection = false
        };
        readonly ToolStripTextBox search = new ToolStripTextBox { AutoSize = false, Width = 180, ToolTipText = "Search" };
        readonly ToolStripButton installedOnly = new ToolStripButton("Installed only") { CheckOnClick = true };
        readonly ToolStripStatusLabel status = new ToolStripStatusLabel("Ready") { Spring = true, TextAlign = ContentAlignment.MiddleLeft };
        readonly ToolStripProgressBar bar = new ToolStripProgressBar { Visible = false };
        readonly ToolStripButton cancelButton = new ToolStripButton("Cancel") { Visible = false };

        CancellationTokenSource job;

        public MainForm(State state)
        {
            this.state = state;
            Text = "Her";
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(820, 540);
            StartPosition = FormStartPosition.CenterScreen;

            list.Columns.Add("Title", 480);
            list.Columns.Add("Store", 90);
            list.Columns.Add("Status", 200);
            list.ContextMenuStrip = new ContextMenuStrip();
            list.ContextMenuStrip.Opening += (s, e) => { BuildMenu(); e.Cancel = Selected == null; };
            list.ItemActivate += (s, e) => PlayOrInstall();

            var tools = new ToolStrip { GripStyle = ToolStripGripStyle.Hidden };
            tools.Items.Add("Play / Install", null, (s, e) => PlayOrInstall());
            tools.Items.Add("Add game", null, (s, e) => AddSideload());
            tools.Items.Add("Refresh", null, (s, e) => RefreshLibrary());

            var accounts = new ToolStripDropDownButton("Accounts");
            foreach (var store in stores)
            {
                var item = new ToolStripMenuItem(store.Name);
                item.DropDownItems.Add("Log in", null, (s, e) => LogIn(store));
                item.DropDownItems.Add("Log out", null, (s, e) => LogOut(store));
                accounts.DropDownItems.Add(item);
            }
            tools.Items.Add(accounts);
            tools.Items.Add("Games folder", null, (s, e) => PickGamesDir());
            tools.Items.Add(new ToolStripSeparator());
            tools.Items.Add(search);
            tools.Items.Add(installedOnly);

            var bottom = new StatusStrip();
            bottom.Items.AddRange(new ToolStripItem[] { status, bar, cancelButton });

            Controls.Add(list);
            Controls.Add(tools);
            Controls.Add(bottom);

            search.TextChanged += (s, e) => ShowGames();
            installedOnly.CheckedChanged += (s, e) => ShowGames();
            cancelButton.Click += (s, e) => job?.Cancel();
            FormClosing += OnClosing;

            foreach (var store in stores) store.LoadInstalled(state.Games, state.Base);
            state.Save();
            ShowGames();
        }

        Game Selected
        {
            get { return list.SelectedItems.Count == 0 ? null : (Game)list.SelectedItems[0].Tag; }
        }

        Store StoreOf(Game game) { return stores.FirstOrDefault(s => s.Name == game.Store); }

        void ShowGames()
        {
            var keep = Selected;
            var text = search.Text.Trim();
            var rows = state.Games
                .Where(g => !installedOnly.Checked || g.Installed)
                .Where(g => (g.Title ?? "").IndexOf(text, StringComparison.CurrentCultureIgnoreCase) >= 0)
                .OrderBy(g => g.Title, StringComparer.CurrentCultureIgnoreCase)
                .Select(g => new ListViewItem(new[] { g.Title, g.Store, StatusOf(g) }) { Tag = g })
                .ToArray();

            list.BeginUpdate();
            list.Items.Clear();
            list.Items.AddRange(rows);
            foreach (var row in rows)
                if (row.Tag == keep) row.Selected = true;
            list.EndUpdate();
        }

        static string StatusOf(Game game)
        {
            if (!game.Installed) return "";
            return Paths.Exists(game.Path) ? "Installed" : "Files missing";
        }

        void BuildMenu()
        {
            var menu = list.ContextMenuStrip.Items;
            menu.Clear();
            var game = Selected;
            if (game == null) return;

            if (game.Store == Sideload)
            {
                menu.Add("Play", null, (s, e) => Play(game, false));
                menu.Add("Edit", null, (s, e) => EditSideload(game));
                menu.Add("Open folder", null, (s, e) => Try(() => Shell.OpenFolder(Path.GetDirectoryName(game.Path))));
                menu.Add("Remove from list", null, (s, e) => RemoveSideload(game));
                return;
            }

            var store = StoreOf(game);
            if (!game.Installed)
            {
                menu.Add("Install", null, (s, e) => Install(game));
                menu.Add("Use existing folder", null, (s, e) => Import(game));
                return;
            }

            menu.Add("Play", null, (s, e) => Play(game, false));
            if (store is Epic) menu.Add("Play offline", null, (s, e) => Play(game, true));
            menu.Add("Open folder", null, (s, e) => Try(() => Shell.OpenFolder(game.Path)));
            menu.Add(new ToolStripSeparator());
            menu.Add("Update", null, async (s, e) => await Job("Updating " + game.Title, (c, p) => store.Update(game, c, p)));
            menu.Add("Verify and repair", null, async (s, e) => await Job("Repairing " + game.Title, (c, p) => store.Repair(game, c, p)));
            menu.Add("Uninstall", null, (s, e) => Uninstall(game));
        }

        void PlayOrInstall()
        {
            var game = Selected;
            if (game == null) return;
            if (game.Installed) Play(game, false);
            else Install(game);
        }

        async void Play(Game game, bool offline)
        {
            try
            {
                if (job == null) status.Text = "Starting " + game.Title;
                if (game.Store == Sideload) Shell.Start(game.Path, game.Args);
                else await StoreOf(game).Launch(game, offline);
                if (job == null && !IsDisposed) status.Text = "Ready";
            }
            catch (Exception ex)
            {
                if (job == null && !IsDisposed) status.Text = "Could not start " + game.Title;
                Fail(ex);
            }
        }

        async void Install(Game game)
        {
            string dir = null;
            Try(() => dir = state.InstallDir());
            if (dir == null || !Ask("Install " + game.Title + " in this folder?\n" + dir)) return;
            await Job("Installing " + game.Title, (c, p) => StoreOf(game).Install(game, dir, c, p));
        }

        async void Import(Game game)
        {
            var folder = PickFolder("Folder that already contains " + game.Title, state.GamesDir);
            if (folder != null) await Job("Importing " + game.Title, (c, p) => StoreOf(game).Import(game, folder));
        }

        async void Uninstall(Game game)
        {
            if (Ask("Uninstall " + game.Title + " and delete its files?\n" + game.Path))
                await Job("Uninstalling " + game.Title, (c, p) => StoreOf(game).Uninstall(game));
        }

        async void RefreshLibrary()
        {
            await Job("Refreshing", async (c, p) =>
            {
                var errors = new List<string>();
                var loggedIn = 0;
                foreach (var store in stores)
                {
                    c.ThrowIfCancellationRequested();
                    status.Text = "Refreshing " + store.Name;
                    try
                    {
                        var fresh = await store.Library();
                        if (fresh == null) continue;
                        loggedIn++;
                        Merge(store, fresh);
                    }
                    catch (Exception ex) { errors.Add(store.Name + ": " + ex.Message); }
                }
                if (errors.Count > 0) throw new Exception(string.Join("\n\n", errors));
                if (loggedIn == 0) throw new Exception("No store is logged in. Use Accounts first.");
            });
        }

        void Merge(Store store, List<Game> fresh)
        {
            var old = state.Games.Where(g => g.Store == store.Name).ToList();
            foreach (var game in fresh) game.Path = old.FirstOrDefault(o => o.Id == game.Id)?.Path;
            // An installed game stays listed even when the store stops returning it.
            fresh.AddRange(old.Where(o => o.Installed && fresh.All(f => f.Id != o.Id)).ToList());
            state.Games.RemoveAll(g => g.Store == store.Name);
            state.Games.AddRange(fresh);
        }

        async void LogIn(Store store)
        {
            var done = await Job("Logging in to " + store.Name, async (c, p) =>
            {
                var login = await store.BeginLogin();
                Shell.OpenUrl(login.Url);
                var values = Dialogs.Fields(this, "Log in to " + store.Name,
                    "1. Log in on the page that opened in your browser.\n" +
                    "2. When it finishes, copy the full address or the text on the page.\n" +
                    "3. Paste it here.", "Address or code", "");
                if (values == null) throw new OperationCanceledException();
                await store.EndLogin(login, Login.ExtractCode(values[0]));
            });
            if (done) RefreshLibrary();
        }

        async void LogOut(Store store)
        {
            if (!Ask("Log out of " + store.Name + "? Installed games stay on disk.")) return;
            await Job("Logging out of " + store.Name, async (c, p) =>
            {
                await store.Logout();
                state.Games.RemoveAll(g => g.Store == store.Name && !g.Installed);
            });
        }

        void AddSideload()
        {
            // DereferenceLinks keeps a chosen shortcut as the shortcut itself.
            using (var pick = new OpenFileDialog
            {
                Title = "Game to add", DereferenceLinks = false,
                Filter = "Programs and scripts|*.exe;*.bat;*.cmd;*.lnk;*.url|All files|*.*"
            })
            {
                if (pick.ShowDialog(this) != DialogResult.OK) return;
                var game = new Game
                {
                    Store = Sideload, Id = Guid.NewGuid().ToString("N"),
                    Title = Path.GetFileNameWithoutExtension(pick.FileName), Path = pick.FileName, Args = ""
                };
                EditSideload(game);
            }
        }

        bool EditSideload(Game game)
        {
            var values = Dialogs.Fields(this, "Game", "", "Title", game.Title, "File", game.Path, "Arguments", game.Args);
            if (values == null) return false;
            if (values[0].Trim() == "" || values[1].Trim() == "")
            {
                Fail(new Exception("Title and file are required."));
                return false;
            }
            game.Title = values[0].Trim();
            game.Path = values[1].Trim().Trim('"');
            game.Args = values[2].Trim();
            if (!state.Games.Contains(game)) state.Games.Add(game);
            Try(state.Save);
            ShowGames();
            return true;
        }

        void RemoveSideload(Game game)
        {
            if (!Ask("Remove " + game.Title + " from the list? Its files stay on disk.")) return;
            state.Games.Remove(game);
            Try(state.Save);
            ShowGames();
        }

        void PickGamesDir()
        {
            var folder = PickFolder("Folder for new installs", state.GamesDir);
            if (folder == null) return;
            state.GamesDir = folder;
            Try(state.Save);
        }

        string PickFolder(string text, string start)
        {
            using (var pick = new FolderBrowserDialog { Description = text, SelectedPath = start ?? "" })
                return pick.ShowDialog(this) == DialogResult.OK ? pick.SelectedPath : null;
        }

        // One job at a time. Starting games stays possible while it runs.
        async Task<bool> Job(string label, Func<CancellationToken, IProgress<string>, Task> work)
        {
            if (job != null)
            {
                Fail(new Exception("Another job is still running."));
                return false;
            }

            job = new CancellationTokenSource();
            status.Text = label;
            bar.Style = ProgressBarStyle.Marquee;
            bar.Visible = cancelButton.Visible = true;
            var result = label + ": done";
            var ok = false;
            var progress = new Progress<string>(line => ShowProgress(label, line));
            try
            {
                await work(job.Token, progress);
                ok = true;
            }
            catch (OperationCanceledException) { result = label + ": cancelled"; }
            catch (Exception ex)
            {
                result = label + ": failed";
                Fail(ex);
            }

            job.Dispose();
            job = null;
            if (IsDisposed) return false;

            bar.Visible = cancelButton.Visible = false;
            status.Text = result;
            Try(() =>
            {
                foreach (var store in stores) store.LoadInstalled(state.Games, state.Base);
                state.Save();
            });
            ShowGames();
            return ok;
        }

        void ShowProgress(string label, string line)
        {
            if (job == null || IsDisposed) return;
            var match = Regex.Match(line, @"Progress: (\d+(?:\.\d+)?)");
            if (!match.Success) match = Regex.Match(line, @"Verification progress: .*\((\d+(?:\.\d+)?)%\)");
            double percent;
            if (!match.Success || !double.TryParse(match.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out percent)) return;

            bar.Style = ProgressBarStyle.Continuous;
            bar.Value = Math.Max(0, Math.Min(100, (int)percent));
            status.Text = label + "  " + percent.ToString("0.0") + "%";
        }

        void OnClosing(object sender, FormClosingEventArgs e)
        {
            if (job == null) return;
            if (e.CloseReason == CloseReason.UserClosing && !Ask("A job is still running. Stop it and close?"))
            {
                e.Cancel = true;
                return;
            }
            job?.Cancel();
        }

        bool Ask(string text)
        {
            return MessageBox.Show(this, text, Text, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) == DialogResult.OK;
        }

        void Try(Action action)
        {
            try { action(); }
            catch (Exception ex) { Fail(ex); }
        }

        void Fail(Exception ex)
        {
            Log.Write(ex.ToString());
            if (!IsDisposed) MessageBox.Show(this, ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static class Dialogs
    {
        // labelsAndValues holds pairs: label, start value. Returns null on cancel.
        public static string[] Fields(IWin32Window owner, string title, string help, params string[] labelsAndValues)
        {
            using (var form = new Form
            {
                Text = title, FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterParent,
                MaximizeBox = false, MinimizeBox = false, ShowInTaskbar = false,
                AutoScaleMode = AutoScaleMode.Dpi, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink
            })
            {
                var panel = new FlowLayoutPanel
                {
                    FlowDirection = FlowDirection.TopDown, WrapContents = false,
                    AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(10)
                };
                if (help != "") panel.Controls.Add(new Label { Text = help, AutoSize = true, Margin = new Padding(3, 3, 3, 10) });

                var boxes = new List<TextBox>();
                for (var i = 0; i < labelsAndValues.Length; i += 2)
                {
                    var box = new TextBox { Text = labelsAndValues[i + 1] ?? "", Width = 460, MaxLength = 0 };
                    boxes.Add(box);
                    panel.Controls.Add(new Label { Text = labelsAndValues[i], AutoSize = true });
                    panel.Controls.Add(box);
                }

                var ok = new Button { Text = "OK", DialogResult = DialogResult.OK, AutoSize = true };
                var cancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, AutoSize = true };
                var buttons = new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink };
                buttons.Controls.Add(ok);
                buttons.Controls.Add(cancel);
                panel.Controls.Add(buttons);

                form.Controls.Add(panel);
                form.AcceptButton = ok;
                form.CancelButton = cancel;
                return form.ShowDialog(owner) == DialogResult.OK ? boxes.Select(b => b.Text).ToArray() : null;
            }
        }
    }
}
