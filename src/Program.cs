using System;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace Her
{
    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            try { Paths.Prepare(); }
            catch (Exception ex) when (ex is IOException || ex is UnauthorizedAccessException)
            {
                MessageBox.Show("This folder is not writable. Move the app to a normal folder.\n" + ex.Message, "Her");
                return 1;
            }

            if (args.Length == 1 && args[0] == "--selftest") return SelfTest.Run();

            // One instance per app folder, so two copies on different drives can coexist.
            var name = "Local\\Her-" + Paths.Base.ToLowerInvariant().Replace('\\', '/');
            bool first;
            using (new Mutex(true, name, out first))
            {
                if (!first)
                {
                    MessageBox.Show("Her is already running.", "Her");
                    return 0;
                }
                try
                {
                    Application.Run(new MainForm(State.Load()));
                    return 0;
                }
                catch (Exception ex)
                {
                    Log.Write(ex.ToString());
                    MessageBox.Show(ex.Message + "\n\nDetails: " + Paths.LogFile, "Her");
                    return 1;
                }
            }
        }
    }
}
