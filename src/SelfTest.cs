using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Her
{
    // Run with: Her.exe --selftest. The result is in data\selftest.txt.
    static class SelfTest
    {
        static readonly StringBuilder Report = new StringBuilder();
        static bool failed;

        public static int Run()
        {
            var dir = Path.Combine(Paths.Data, "self test (1)");
            Directory.CreateDirectory(dir);

            Case("bat file starts with arguments and its own folder", () => BatStarts(dir));
            Case("missing file is reported", () =>
            {
                try { Shell.Start(Path.Combine(dir, "nope.bat")); }
                catch (FileNotFoundException) { return; }
                throw new Exception("no error was raised");
            });
            Case("paths follow a moved app folder", () =>
            {
                Equal(dir, Paths.Relocate(@"Q:\old\data\self test (1)", @"Q:\old\"));
                Equal(dir, Paths.Relocate(@"Q:\" + dir.Substring(Path.GetPathRoot(dir).Length), null));
                Equal(@"Q:\gone", Paths.Relocate(@"Q:\gone", null));
            });
            Case("login codes are recognised", () =>
            {
                Equal("abc", Login.ExtractCode(" abc "));
                Equal("abc", Login.ExtractCode("https://embed.gog.com/on_login_success?origin=client&code=abc"));
                Equal("abc", Login.ExtractCode("https://www.amazon.com/?x=1&openid.oa2.authorization_code=abc&y=2"));
                Equal("abc", Login.ExtractCode("{\"authorizationCode\":\"abc\",\"sid\":null}"));
            });
            Case("arguments are quoted", () =>
            {
                Equal("plain", Tool.Quote("plain"));
                Equal("\"C:\\my games\\\\\"", Tool.Quote("C:\\my games\\"));
                Equal("\"a\\\"b\"", Tool.Quote("a\"b"));
            });
            foreach (var tool in new[] { "legendary", "gogdl", "nile" })
                Case(tool + " runs", () => Task.Run(() => Tool.Run(tool, new[] { "--version" })).Result.Check());
            Case("legendary keeps its data in the app folder", () =>
            {
                Task.Run(() => Tool.Run("legendary", new[] { "list-installed", "--json" })).Result.Check();
                if (Directory.GetFileSystemEntries(Paths.Legendary).Length == 0) throw new Exception("data folder is empty");
            });

            Case("test files are removed", () => Directory.Delete(dir, true));
            File.WriteAllText(Path.Combine(Paths.Data, "selftest.txt"), Report.ToString());
            return failed ? 1 : 0;
        }

        static void BatStarts(string dir)
        {
            var bat = Path.Combine(dir, "my game (test).bat");
            var marker = Path.Combine(dir, "marker.txt");
            File.WriteAllText(bat, "@echo off\r\n>marker.tmp echo %~1\r\nren marker.tmp marker.txt\r\n");
            Shell.Start(bat, "\"hello world\"");

            var clock = Stopwatch.StartNew();
            while (!File.Exists(marker))
            {
                if (clock.Elapsed.TotalSeconds > 30) throw new Exception("the bat file did not run");
                Thread.Sleep(100);
            }
            Equal("hello world", File.ReadAllText(marker).Trim());
            // Lets cmd.exe release the folder before it is deleted.
            Thread.Sleep(1000);
        }

        static void Case(string name, Action test)
        {
            try
            {
                test();
                Report.AppendLine("ok    " + name);
            }
            catch (Exception ex)
            {
                failed = true;
                Report.AppendLine("FAIL  " + name + ": " + ex.GetBaseException().Message);
            }
        }

        static void Equal(string expected, string actual)
        {
            if (expected != actual) throw new Exception("expected [" + expected + "] but got [" + actual + "]");
        }
    }
}
