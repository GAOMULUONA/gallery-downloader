using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace GalleryDesktop
{
    public enum FolderConfirmDecision
    {
        Allow,
        Skip,
        AllowAlways,
    }

    /// <summary>
    /// Folder-name normalisation for the download library.
    /// Similar names ("indo curry", "indo curry | in-ka of the dead",
    /// "indo curry（印度カリー）") resolve to one folder; the most complete
    /// name wins and the others are renamed/merged into it.
    /// Numbers (蝶子II vs 蝶子III, 第1話 vs 第2話) are never merged.
    /// </summary>
    internal static class PathNaming
    {
        public static readonly List<string> Notes = new List<string>();

        /// <summary>Called before a rename/merge plan executes. Returns null
        /// when no callback is installed (defaults to Allow).</summary>
        public static Func<string, FolderConfirmDecision> ConfirmHook;

        public static void ResetNotes()
        {
            Notes.Clear();
        }

        /// <summary>Normalised comparison key: aliases split on |, bracket
        /// annotations removed, punctuation/spaces dropped, case folded.
        /// Digits are kept so numbered entries stay distinct.</summary>
        public static string Key(string name)
        {
            var text = (name ?? "").Trim().ToLowerInvariant();
            if (text.Length == 0) return "";
            text = Regex.Replace(text, @"\s*[|｜]\s*", " ");
            text = Regex.Replace(text, @"[\(\（][^\)\）]*[\)\）]", " ");
            text = Regex.Replace(text, @"[\[\【][^\]\】]*[\]\】]", " ");
            var builder = new StringBuilder();
            foreach (var ch in text)
            {
                if (char.IsLetterOrDigit(ch)) builder.Append(ch);
            }
            return builder.ToString();
        }

        public static string Digits(string name)
        {
            return Regex.Replace(name ?? "", @"[^0-9]", "");
        }

        private static string RomanTokens(string name)
        {
            var matches = Regex.Matches(name ?? "", @"(?<![A-Za-z])([IVXLCDM]{1,6})(?![A-Za-z])");
            var list = new List<string>();
            foreach (Match match in matches) list.Add(match.Groups[1].Value);
            list.Sort(StringComparer.Ordinal);
            return string.Join(",", list);
        }

        /// <summary>Comparison key with alias lists collapsed to the first
        /// alias: "indo curry | in-ka of the dead" and "indo curry（印度カリー）"
        /// both become "indocurry".</summary>
        public static string PrimaryKey(string name)
        {
            var text = (name ?? "").Trim().ToLowerInvariant();
            var cut = text.IndexOfAny(new[] { '（', '(', '[', '【' });
            if (cut > 0) text = text.Substring(0, cut);
            text = Regex.Split(text, @"\s*[_|｜&＆]\s*")[0];
            var builder = new StringBuilder();
            foreach (var ch in text)
            {
                if (char.IsLetterOrDigit(ch)) builder.Append(ch);
            }
            return builder.ToString();
        }

        /// <summary>True when two folder names denote the same creator/work.
        /// Only safe signals are used: identical key, or identical primary
        /// alias (so "indo curry | in-ka of the dead" matches "indo curry").
        /// Substring containment is deliberately NOT used: it merged
        /// unrelated names such as "toku" with "kuromotokun".</summary>
        /// <summary>Comparison keys of the bracketed Japanese title parts, e.g.
        /// "Chouko Kanzenban（蝶子 【完全版】）" -> "蝶子完全版".</summary>
        private static List<string> ParentheticalKeys(string name)
        {
            var keys = new List<string>();
            foreach (Match match in Regex.Matches(name ?? "", @"[\(\（]([^\)\）]*)[\)\）]"))
            {
                var key = Key(match.Groups[1].Value);
                if (key.Length >= 2) keys.Add(key);
            }
            return keys;
        }

        public static bool Similar(string a, string b)
        {
            var ka = Key(a);
            var kb = Key(b);
            if (ka.Length == 0 || kb.Length == 0) return false;
            if (!string.Equals(Digits(a), Digits(b), StringComparison.Ordinal)) return false;
            if (!string.Equals(RomanTokens(a), RomanTokens(b), StringComparison.Ordinal)) return false;
            if (string.Equals(ka, kb, StringComparison.Ordinal)) return true;
            var pa = PrimaryKey(a);
            var pb = PrimaryKey(b);
            if (pa.Length >= 3 && string.Equals(pa, pb, StringComparison.Ordinal)) return true;
            // Bilingual form "English（日文标题）" vs plain Japanese title:
            // 蝶子 【完全版】 reuses Chouko Kanzenban（蝶子 【完全版】）.
            var parenA = ParentheticalKeys(a);
            var parenB = ParentheticalKeys(b);
            if (parenA.Any(key => string.Equals(key, kb, StringComparison.Ordinal))) return true;
            if (parenB.Any(key => string.Equals(key, ka, StringComparison.Ordinal))) return true;
            return false;
        }
        /// <summary>Higher = more complete / more informative name.
        /// Prefer names carrying a parenthetical alias (longer alias text
        /// wins, e.g. "+ 初期設定資料集"), keep the primary part short and
        /// penalise stray brackets so a clean name beats a typo variant.</summary>
        public static int Fullness(string name)
        {
            var text = (name ?? "").Trim();
            var match = Regex.Match(text, @"[\(\（]([^\)\）]*)[\)\）]");
            var paren = match.Success ? match.Groups[1].Value : "";
            var junk = Regex.Matches(text, @"[\[\]【】]").Count;
            return (match.Success ? 100 + paren.Length : 0) - PrimaryKey(text).Length - junk * 10;
        }

        public static string PickMostComplete(IEnumerable<string> names)
        {
            string best = "";
            foreach (var name in names)
            {
                if (string.IsNullOrWhiteSpace(name)) continue;
                if (best.Length == 0) { best = name; continue; }
                var score = Fullness(name);
                var bestScore = Fullness(best);
                if (score > bestScore || (score == bestScore && name.Length < best.Length)) best = name;
            }
            return best;
        }

        /// <summary>
        /// Resolve the folder for <paramref name="desired"/> under
        /// <paramref name="parent"/>: reuse an existing similar folder,
        /// renaming/merging it into the more complete name. A confirmation
        /// hook may veto the file operations (Skip -> the new name is used
        /// without touching existing directories).
        /// </summary>
        public static string ResolveFolder(string parent, string desired)
        {
            if (string.IsNullOrWhiteSpace(parent) || string.IsNullOrWhiteSpace(desired))
                return desired;
            Directory.CreateDirectory(parent);
            var existing = Directory.GetDirectories(parent)
                .Select(Path.GetFileName)
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .ToList();
            var matches = existing.Where(name => Similar(desired, name)).ToList();
            if (matches.Count == 0) return desired;

            var chosen = PickMostComplete(matches.Concat(new[] { desired }));
            if (!string.Equals(chosen, desired, StringComparison.OrdinalIgnoreCase))
                Notes.Add("已复用更完整目录：" + chosen);
            var actions = matches
                .Where(match => !string.Equals(match, chosen, StringComparison.OrdinalIgnoreCase))
                .ToList();
            if (actions.Count == 0) return chosen;

            var summary = new StringBuilder();
            summary.AppendLine("检测到相似目录，将整理为更完整的名称：");
            foreach (var action in actions)
                summary.AppendLine("  " + action + "  →  " + chosen);
            summary.AppendLine("内容会移动；同名文件内容不同会保留两份（加 (2) 后缀）。");

            var decision = ConfirmHook == null
                ? FolderConfirmDecision.Allow
                : ConfirmHook(summary.ToString());
            if (decision == FolderConfirmDecision.Skip)
            {
                Notes.Add("已跳过目录整理，本次使用新目录：" + chosen);
                return chosen;
            }

            foreach (var match in actions)
            {
                var from = Path.Combine(parent, match);
                var to = Path.Combine(parent, chosen);
                try
                {
                    if (!Directory.Exists(to))
                    {
                        Directory.Move(from, to);
                        Notes.Add("已重命名目录：" + match + " → " + chosen);
                    }
                    else
                    {
                        MergeDirectories(from, to);
                        Notes.Add("已合并目录：" + match + " → " + chosen);
                    }
                }
                catch
                {
                    // Keep going: worst case the old folder stays untouched.
                }
            }
            return chosen;
        }

        /// <summary>Move everything from source into target recursively.
        /// Identical files (same size + SHA256) are removed from source;
        /// different files keep both, the incoming one gets " (2)".
        /// </summary>
        public static void MergeDirectories(string source, string target)
        {
            if (!Directory.Exists(source)) return;
            Directory.CreateDirectory(target);
            foreach (var dir in Directory.GetDirectories(source, "*", SearchOption.AllDirectories))
            {
                var rel = dir.Substring(source.Length).TrimStart(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                Directory.CreateDirectory(Path.Combine(target, rel));
            }
            foreach (var file in Directory.GetFiles(source, "*", SearchOption.AllDirectories))
            {
                var rel = file.Substring(source.Length).TrimStart(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                var dest = Path.Combine(target, rel);
                Directory.CreateDirectory(Path.GetDirectoryName(dest) ?? target);
                if (File.Exists(dest))
                {
                    if (SameFile(file, dest))
                    {
                        TryDelete(file);
                        continue;
                    }
                    dest = ConflictPath(dest);
                }
                try { File.Move(file, dest); }
                catch
                {
                    // Leave the file in place rather than losing it.
                }
            }
            TryDeleteEmptyTree(source);
        }

        public static bool SameFile(string a, string b)
        {
            try
            {
                var infoA = new FileInfo(a);
                var infoB = new FileInfo(b);
                if (infoA.Length != infoB.Length) return false;
                return Hash(a) == Hash(b);
            }
            catch
            {
                return false;
            }
        }

        private static string Hash(string path)
        {
            using (var sha = SHA256.Create())
            using (var stream = File.OpenRead(path))
            {
                return Convert.ToBase64String(sha.ComputeHash(stream));
            }
        }

        private static string ConflictPath(string path)
        {
            var dir = Path.GetDirectoryName(path) ?? "";
            var name = Path.GetFileNameWithoutExtension(path);
            var ext = Path.GetExtension(path);
            for (var i = 2; i < 1000; i++)
            {
                var candidate = Path.Combine(dir, name + " (" + i + ")" + ext);
                if (!File.Exists(candidate) && !Directory.Exists(candidate)) return candidate;
            }
            return Path.Combine(dir, name + " (copy)" + ext);
        }

        private static void TryDelete(string path)
        {
            try { File.Delete(path); } catch { }
        }

        private static void TryDeleteEmptyTree(string dir)
        {
            try
            {
                if (!Directory.Exists(dir)) return;
                foreach (var sub in Directory.GetDirectories(dir, "*", SearchOption.AllDirectories)
                    .OrderByDescending(path => path.Length))
                {
                    if (Directory.GetFiles(sub).Length == 0 && Directory.GetDirectories(sub).Length == 0)
                        Directory.Delete(sub);
                }
                if (Directory.GetFiles(dir).Length == 0 && Directory.GetDirectories(dir).Length == 0)
                    Directory.Delete(dir);
            }
            catch { }
        }
    }
}
