using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GalleryDesktop
{
    public class Tag
    {
        public int id { get; set; }
        public string type { get; set; }
        public string name { get; set; }
        public string slug { get; set; }
        public string url { get; set; }
    }

    public class Gallery
    {
        public string source { get; set; }
        public string id { get; set; }
        public string url { get; set; }
        public string englishTitle { get; set; }
        public string japaneseTitle { get; set; }
        public List<string> artists { get; set; }
        public List<Tag> tags { get; set; }
        public List<string> languages { get; set; }
        public int pages { get; set; }
        public List<string> pageUrls { get; set; }
        public string coverUrl { get; set; }
        public bool uncensored { get; set; }
        public string media_id { get; set; }
        public string accessToken { get; set; }
        public string officialUrl { get; set; }
        public Gallery()
        {
            artists = new List<string>();
            tags = new List<Tag>();
            languages = new List<string>();
            pageUrls = new List<string>();
        }

        public string DisplayTitle
        {
            get { return string.IsNullOrWhiteSpace(englishTitle) ? japaneseTitle : englishTitle; }
        }
    }

    public class WebMessage
    {
        public string type { get; set; }
        public Gallery gallery { get; set; }
        public string root { get; set; }
        public string format { get; set; }
        public string url { get; set; }
        public string source { get; set; }
        public string issue { get; set; }
        public bool deep { get; set; }
        public bool fresh { get; set; }
        public string action { get; set; }
        public string mode { get; set; }
        public Dictionary<string, object> payload { get; set; }
    }

    public class DownloadConfirmForm : Form
    {
        public DownloadConfirmForm(string title, string path, List<string> warnings, bool overwrite)
        {
            Text = "准备下载";
            Width = 620;
            Height = 360;
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            BackColor = Color.FromArgb(23, 23, 31);
            ForeColor = Color.FromArgb(232, 232, 239);
            Font = new Font("Microsoft YaHei UI", 9f);

            var heading = new Label { Text = overwrite ? "目标文件已存在，将覆盖下载" : "准备下载", Left = 20, Top = 16, Width = 560, Height = 24, Font = new Font("Microsoft YaHei UI", 12f, FontStyle.Bold), ForeColor = overwrite ? Color.FromArgb(240, 160, 90) : Color.White };
            var pathLabel = new Label { Text = "保存路径", Left = 20, Top = 52, Width = 560, Height = 18, ForeColor = Color.FromArgb(160, 160, 180) };
            var pathBox = new TextBox { Left = 20, Top = 74, Width = 560, Height = 52, Multiline = true, ReadOnly = true, Text = path, BackColor = Color.FromArgb(31, 31, 41), ForeColor = Color.FromArgb(210, 210, 225), BorderStyle = BorderStyle.FixedSingle };
            var warnLabel = new Label { Text = "目录 / 文件提示", Left = 20, Top = 136, Width = 560, Height = 18, ForeColor = Color.FromArgb(160, 160, 180) };
            var warnBox = new TextBox { Left = 20, Top = 158, Width = 560, Height = 96, Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, Text = warnings.Count > 0 ? string.Join("\r\n", warnings) : "无", BackColor = Color.FromArgb(31, 31, 41), ForeColor = Color.FromArgb(225, 205, 160), BorderStyle = BorderStyle.FixedSingle };
            var cancel = new Button { Text = "取消", Left = 404, Top = 274, Width = 82, Height = 30, DialogResult = DialogResult.Cancel, FlatStyle = FlatStyle.Flat };
            var start = new Button { Text = overwrite ? "覆盖并下载" : "开始下载", Left = 494, Top = 274, Width = 96, Height = 30, DialogResult = DialogResult.OK, BackColor = Color.FromArgb(217, 77, 122), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
            start.FlatAppearance.BorderSize = 0;
            cancel.FlatAppearance.BorderColor = Color.FromArgb(70, 70, 88);
            Controls.AddRange(new Control[] { heading, pathLabel, pathBox, warnLabel, warnBox, cancel, start });
            AcceptButton = start;
            CancelButton = cancel;
        }
    }

    public class DownloadProgressForm : Form
    {
        private readonly Label status = new Label();
        private readonly ProgressBar bar = new ProgressBar();
        private readonly Button cancel = new Button();
        public readonly CancellationTokenSource Cancellation = new CancellationTokenSource();
        public bool Finished { get; private set; }

        public DownloadProgressForm()
        {
            Text = "下载中";
            Width = 560;
            Height = 170;
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ControlBox = false;
            BackColor = Color.FromArgb(23, 23, 31);
            ForeColor = Color.FromArgb(232, 232, 239);
            Font = new Font("Microsoft YaHei UI", 9f);
            var title = new Label { Text = "正在下载作品", Left = 20, Top = 16, Width = 500, Height = 24, Font = new Font("Microsoft YaHei UI", 11f, FontStyle.Bold), ForeColor = Color.White };
            status.Left = 20; status.Top = 54; status.Width = 500; status.Height = 20; status.Text = "准备下载…"; status.ForeColor = Color.FromArgb(190, 190, 210);
            bar.Left = 20; bar.Top = 82; bar.Width = 500; bar.Height = 14; bar.Minimum = 0; bar.Maximum = 1;
            cancel.Text = "取消"; cancel.Left = 438; cancel.Top = 108; cancel.Width = 82; cancel.Height = 28; cancel.FlatStyle = FlatStyle.Flat; cancel.FlatAppearance.BorderColor = Color.FromArgb(70, 70, 88);
            cancel.Click += (s, e) => { Cancellation.Cancel(); status.Text = "正在取消…"; cancel.Enabled = false; };
            Controls.AddRange(new Control[] { title, status, bar, cancel });
        }

        public void UpdateProgress(int current, int total, string text)
        {
            if (InvokeRequired) { BeginInvoke((Action)(() => UpdateProgress(current, total, text))); return; }
            if (Finished) return;
            bar.Maximum = Math.Max(1, total);
            bar.Value = Math.Max(0, Math.Min(total, current));
            if (!string.IsNullOrEmpty(text)) status.Text = text;
        }

        public void Finish(string text, bool ok)
        {
            if (InvokeRequired) { BeginInvoke((Action)(() => Finish(text, ok))); return; }
            Finished = true;
            status.Text = text;
            if (ok) bar.Value = bar.Maximum;
            Close();
        }
    }

    public class MainForm : Form
    {
        private const int Port = 8790;
        private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private readonly WebView2 webView = new WebView2();
        private bool webReady = false;
        private bool serverStarted = false;
        private string pageHtml = "";
        private static readonly ConcurrentDictionary<string, byte[]> ImageCache =
            new ConcurrentDictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        private const int ImageCacheLimit = 600;
        private static readonly SemaphoreSlim ImageFetchLimiter = new SemaphoreSlim(4);
        private static readonly string CoverCacheDirectory = ResolveCoverCacheDirectory();
        private static readonly TimeSpan CoverCacheTtl = TimeSpan.FromHours(4);
        private const long CoverCacheLimitBytes = 500L * 1024 * 1024;
        private static readonly object CoverCacheSweepLock = new object();
        private static DateTime lastCoverCacheSweepUtc = DateTime.MinValue;

        private string pendingPayload = "";
        private string activeClientId = "";
        private string pendingCommand = "";
        // Watchdog for browser-executed commands (magazine search): the userscript
        // runs them, so a closed/sleeping browser tab would otherwise hang the UI.
        private DateTime lastClientPollUtc = DateTime.MinValue;
        private string lastMagazineRequestId = "";
        private string lastMagazineCommandJson = "";
        private volatile bool magazineAnswered = true;
        private DateTime magazineStartedUtc = DateTime.MinValue;
        private DateTime magazineAckUtc = DateTime.MinValue;
        private DateTime magazinePartialUtc = DateTime.MinValue;
        private const int MagazineWatchdogTickMs = 20000;
        private const int MagazineIdleBrowserSeconds = 15;
        private const int MagazineHardTimeoutSeconds = 180;
        private System.Threading.Timer magazineWatchdog;
        private readonly Queue<string> pendingReclassify = new Queue<string>();
        private readonly object commandLock = new object();
        private Gallery pendingGallery;
        private string pendingFormat = "";
        private CancellationTokenSource downloadCancellation;
        private const int DownloadQueueMax = 20;

        private sealed class DownloadRequest
        {
            public Gallery Gallery;
            public string Root;
            public string Format;
            public string Extension;
            public bool Official;
            public string TargetPath;
            public string Title;
            public string Mode;
        }

        private readonly object downloadQueueLock = new object();
        private readonly Queue<DownloadRequest> downloadQueue = new Queue<DownloadRequest>();
        private bool downloadBusy;
        private DownloadRequest activeDownload;
        private readonly Dictionary<string, string> officialResults = new Dictionary<string, string>();
        private readonly object officialLock = new object();

        private FileSystemWatcher uiWatcher;
        private System.Windows.Forms.Timer uiReloadTimer;

        public MainForm()
        {
            Text = "多源作品下载器";
            Width = 1151;
            Height = 653;
            MinimumSize = new Size(720, 600);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(17, 17, 22);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            webView.Dock = DockStyle.Fill;
            Controls.Add(webView);
            PathNaming.ConfirmHook = AskFolderMerge;
            Shown += async (s, e) =>
            {
                StartServer();
                try
                {
                    var startRoot = ReadSettingString("root");
                    if (!string.IsNullOrWhiteSpace(startRoot)) CleanupStaleResume(startRoot);
                }
                catch { }
                await InitWebView();
            };
            FormClosing += (s, e) => { };
        }

        private async Task InitWebView()
        {
            try
            {
                var dataDir = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "webview-data");
                Directory.CreateDirectory(dataDir);
                var envOptions = new CoreWebView2EnvironmentOptions(
                    "--remote-debugging-port=9223 --remote-allow-origins=*"
                );
                var env = await CoreWebView2Environment.CreateAsync(null, dataDir, envOptions);
                await webView.EnsureCoreWebView2Async(env);
                webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
                webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                webView.CoreWebView2.WebMessageReceived += OnWebMessage;
                webView.CoreWebView2.NewWindowRequested += (s, e) =>
                {
                    e.Handled = true;
                    OpenExternalUrl(e.Uri);
                };
                webView.CoreWebView2.NavigationCompleted += (s, e) =>
                {
                    webReady = true;
                    if (!string.IsNullOrEmpty(pendingPayload))
                    {
                        PushPayload(pendingPayload);
                        pendingPayload = "";
                    }
                };
                var baseDir = Path.GetDirectoryName(Application.ExecutablePath);
                var htmlPath = Path.Combine(baseDir, "ui.html");
                var cssPath = Path.Combine(baseDir, "panel.css");
                var html = File.ReadAllText(htmlPath, Encoding.UTF8);
                if (File.Exists(cssPath))
                    html = html.Replace("/*__PANEL_CSS__*/", File.ReadAllText(cssPath, Encoding.UTF8));
                pageHtml = html;
                webView.CoreWebView2.Navigate("http://127.0.0.1:" + Port + "/");
                try
                {
                    uiWatcher = new FileSystemWatcher(baseDir, "ui.html");
                    uiWatcher.NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.Size;
                    uiReloadTimer = new System.Windows.Forms.Timer { Interval = 600 };
                    uiReloadTimer.Tick += (s, e) =>
                    {
                        uiReloadTimer.Stop();
                        try { webView.CoreWebView2?.Reload(); } catch { }
                    };
                    FileSystemEventHandler reloadHandler = (s, e) =>
                    {
                        try { BeginInvoke((Action)(() => { uiReloadTimer.Stop(); uiReloadTimer.Start(); })); } catch { }
                    };
                    uiWatcher.Changed += reloadHandler;
                    uiWatcher.Created += reloadHandler;
                    uiWatcher.Deleted += reloadHandler;
                    uiWatcher.Renamed += (s, e) => reloadHandler(s, (FileSystemEventArgs)e);
                    uiWatcher.EnableRaisingEvents = true;
                }
                catch { }
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "WebView2 初始化失败：\n" + ex.Message, "错误");
            }
        }

        private void PushPayload(string payload)
        {
            lastPayloadRaw = payload ?? "";
            try
            {
                File.WriteAllText(
                    Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "last-payload.json"),
                    payload ?? "");
            }
            catch { }
            Dictionary<string, object> data = null;
            try
            {
                data = json.Deserialize<Dictionary<string, object>>(payload);
                if (data != null && data.ContainsKey("clientId"))
                    activeClientId = Convert.ToString(data["clientId"]);
            }
            catch { }

            if (data != null)
            {
                nhentaiLatestPayload = data;
                try
                {
                    ApplyZeriMetaCache(data);
                    ApplyNhentaiMetaCache(data);
                    payload = json.Serialize(data);
                }
                catch { }
            }
            if (!webReady)
            {
                pendingPayload = payload;
                if (data != null) { QueueZeriEnrichment(data); QueueNhentaiEnrichment(data, false); }
                return;
            }
            try
            {
                webView.CoreWebView2.ExecuteScriptAsync("window.renderData(" + payload + ");");
                WindowState = FormWindowState.Normal;
                Activate();
                BringToFront();
            }
            catch { }
            if (data != null) { QueueZeriEnrichment(data); QueueNhentaiEnrichment(data, false); }
            else LogZeriEnrich("push-payload-unparsed len=" + (payload ?? "").Length);
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                var message = json.Deserialize<WebMessage>(e.WebMessageAsJson);
                if (message == null) return;
                if (message.type == "ready")
                {
                    var appRoot = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "downloads");
                    var downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads", "GalleryDownloader");
                    var defaultRoot = downloads;
                    try
                    {
                        Directory.CreateDirectory(downloads);
                    }
                    catch
                    {
                        defaultRoot = appRoot;
                        try { Directory.CreateDirectory(appRoot); } catch { }
                    }
                    var savedRoot = LoadSavedRoot();
                    if (!string.IsNullOrWhiteSpace(savedRoot) && Directory.Exists(savedRoot))
                        defaultRoot = savedRoot;
                    webView.CoreWebView2.ExecuteScriptAsync("window.setRoot(" + json.Serialize(defaultRoot) + ");");
                    return;
                }
                if (message.type == "pick")
                {
                    using (var dialog = new FolderBrowserDialog())
                    {
                        var savedPick = LoadSavedRoot();
                        if (!string.IsNullOrWhiteSpace(savedPick) && Directory.Exists(savedPick))
                            dialog.SelectedPath = savedPick;
                        if (dialog.ShowDialog(this) == DialogResult.OK)
                        {
                            SaveRoot(dialog.SelectedPath);
                            var path = json.Serialize(dialog.SelectedPath);
                            webView.CoreWebView2.ExecuteScriptAsync("window.setRoot(" + path + ");");
                        }
                    }
                    return;
                }
                if (message.type == "open" && !string.IsNullOrWhiteSpace(message.url))
                {
                    OpenExternalUrl(message.url);
                    return;
                }
                if (message.type == "command")
                {
                    lock (commandLock)
                    {
                        pendingCommand = json.Serialize(new { source = message.source, deep = message.deep, fresh = message.fresh, action = message.action });
                    }
                    var actionText = Convert.ToString(message.action);
                    var statusText = string.Equals(actionText, "artist-works", StringComparison.OrdinalIgnoreCase)
                        ? "已请求浏览器加载同作者作品…"
                        : string.Equals(actionText, "clear-cache", StringComparison.OrdinalIgnoreCase)
                            ? "正在清空详情缓存…"
                            : string.Equals(actionText, "hydrate-rest", StringComparison.OrdinalIgnoreCase)
                                ? "正在请求浏览器继续补全…"
                                : "已请求浏览器重新收集…";
                    webView.CoreWebView2.ExecuteScriptAsync(
                        "window.setStatus(" + json.Serialize(statusText) + ");");
                    return;
                }
                if (message.type == "hydrate-desktop")
                {
                    StartDesktopHydration();
                    return;
                }
                if (message.type == "hydrate-rest")
                {
                    // Also ask the browser to hydrate its remaining lightweight
                    // candidates; desktop metadata alone leaves the page's own
                    // pending list untouched and triggers a second pass later.
                    lock (commandLock)
                    {
                        pendingCommand = json.Serialize(new { action = "hydrate-rest" });
                    }
                    try
                    {
                        webView.CoreWebView2.ExecuteScriptAsync(
                            "window.setStatus('已请求浏览器继续补全剩余候选…');");
                    }
                    catch { }
                    return;
                }
                if (message.type == "export-diagnostics")
                {
                    try
                    {
                        var diagPath = WriteDiagnosticsPackage(message.payload);
                        LogZeriEnrich("diag-export " + diagPath);
                        try
                        {
                            webView.CoreWebView2.ExecuteScriptAsync(
                                "window.setStatus(" + json.Serialize("诊断已导出：" + diagPath) + ");"
                                + "if(window.setCollectState){window.setCollectState('ok','诊断已导出');}");
                            Process.Start("explorer.exe", "/select,\"" + diagPath + "\"");
                        }
                        catch { }
                    }
                    catch (Exception ex)
                    {
                        LogZeriEnrich("diag-export-error " + ex.GetType().Name + ": " + ex.Message);
                        try
                        {
                            webView.CoreWebView2.ExecuteScriptAsync(
                                "window.setStatus(" + json.Serialize("诊断导出失败：" + ex.Message) + ");"
                                + "if(window.setCollectState){window.setCollectState('error','诊断导出失败');}");
                        }
                        catch { }
                    }
                    return;
                }
                if (message.type == "hentaizap-gallery" && !string.IsNullOrWhiteSpace(message.url))
                {
                    lock (commandLock)
                    {
                        pendingCommand = json.Serialize(new
                        {
                            action = "hentaizap-gallery",
                            requestId = Guid.NewGuid().ToString("N"),
                            url = message.url,
                        });
                    }
                    webView.CoreWebView2.ExecuteScriptAsync("window.setStatus('正在解析 HentaiZap 链接…');");
                    return;
                }
                if (message.type == "magazine-search" && !string.IsNullOrWhiteSpace(message.issue))
                {
                    var magazineRequestId = Guid.NewGuid().ToString("N");
                    var commandJson = json.Serialize(new
                    {
                        action = "magazine-search",
                        requestId = magazineRequestId,
                        issue = message.issue,
                        gallery = message.gallery,
                    });
                    lastMagazineRequestId = magazineRequestId;
                    lastMagazineCommandJson = commandJson;
                    magazineAnswered = false;
                    magazineStartedUtc = DateTime.UtcNow;
                    magazineAckUtc = magazineStartedUtc;
                    magazinePartialUtc = DateTime.MinValue;
                    lock (commandLock)
                    {
                        pendingCommand = commandJson;
                    }
                    webView.CoreWebView2.ExecuteScriptAsync("window.setStatus('正在搜索 HentaiZap 杂志…');");
                    StartMagazineWatchdog(magazineRequestId);
                    return;
                }
                if (message.type == "hydrate-gallery" && message.gallery != null)
                {
                    lock (commandLock)
                    {
                        pendingCommand = json.Serialize(new
                        {
                            action = "hydrate-gallery",
                            requestId = Guid.NewGuid().ToString("N"),
                            gallery = message.gallery,
                        });
                    }
                    webView.CoreWebView2.ExecuteScriptAsync("window.setStatus('正在补全候选…');");
                    return;
                }
                if (message.type == "download" && message.gallery != null)
                {
                    PrepareDownload(message.gallery, message.root, message.format);
                }
                if (message.type == "start-download" && message.gallery != null)
                {
                    StartConfirmedDownload(message.gallery, message.root, message.format, message.mode);
                }
                if (message.type == "abort-download")
                {
                    try
                    {
                        if (downloadCancellation != null) downloadCancellation.Cancel();
                    }
                    catch { }
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "处理浏览器数据失败：\n" + ex.Message, "错误");
            }
        }

        /// <summary>
        /// Magazine search is executed by the userscript in the browser, so the
        /// desktop only waits for a POST /api/magazine-result. If the browser tab
        /// is closed or asleep, no request ever happens; surface that instead of
        /// spinning forever.
        /// </summary>
        private void StartMagazineWatchdog(string requestId)
        {
            try { magazineWatchdog?.Dispose(); } catch { }
            try
            {
                magazineWatchdog = new System.Threading.Timer(_ =>
                {
                    try
                    {
                        if (magazineAnswered) return;
                        if (!string.Equals(requestId, lastMagazineRequestId, StringComparison.Ordinal)) return;

                        var now = DateTime.UtcNow;
                        var elapsedSeconds = (now - magazineStartedUtc).TotalSeconds;
                        var browserSeenSeconds = lastClientPollUtc == DateTime.MinValue
                            ? -1
                            : (int)(now - lastClientPollUtc).TotalSeconds;
                        var browserConnected = browserSeenSeconds >= 0
                            && browserSeenSeconds <= MagazineIdleBrowserSeconds;
                        var lastActivityUtc = magazineStartedUtc;
                        if (magazineAckUtc > lastActivityUtc) lastActivityUtc = magazineAckUtc;
                        if (magazinePartialUtc > lastActivityUtc) lastActivityUtc = magazinePartialUtc;
                        var sinceActivitySeconds = (now - lastActivityUtc).TotalSeconds;

                        // The browser is still polling (and the command was acked or
                        // partial results arrived), so it is not "dead": a slow Zeri/
                        // HentaiZap source must not be reported as a missing browser.
                        if (browserConnected
                            && elapsedSeconds < MagazineHardTimeoutSeconds
                            && sinceActivitySeconds < MagazineHardTimeoutSeconds)
                        {
                            try { magazineWatchdog?.Change(MagazineWatchdogTickMs, System.Threading.Timeout.Infinite); } catch { }
                            return;
                        }

                        magazineAnswered = true;
                        lock (commandLock)
                        {
                            if (string.Equals(pendingCommand, lastMagazineCommandJson, StringComparison.Ordinal))
                                pendingCommand = "";
                        }

                        string detail;
                        if (!browserConnected)
                        {
                            detail = browserSeenSeconds < 0
                                ? "最近没有检测到任何浏览器页面在连接下载器。"
                                : "最近一次浏览器连接在 " + browserSeenSeconds + " 秒前。";
                        }
                        else
                        {
                            detail = "浏览器已连接，但杂志搜索在 " + (int)elapsedSeconds
                                + " 秒内没有返回（可能是某个源超时或标签页被节流）。";
                        }
                        BeginInvoke((Action)(() =>
                        {
                            try
                            {
                                var payload = json.Serialize(new
                                {
                                    error = "杂志搜索失败：" + detail
                                        + " 请确认浏览器标签页仍在前台运行，再点「重新搜索」；若刚从睡眠恢复，请刷新 nhentai 页面。",
                                    sources = new object[0],
                                    results = new object[0],
                                    partial = false,
                                });
                                webView.CoreWebView2.ExecuteScriptAsync(
                                    "window.applyMagazineResults(" + payload + ");"
                                );
                            }
                            catch { }
                        }));
                    }
                    catch { }
                }, null, 15000, System.Threading.Timeout.Infinite);
            }
            catch { }
        }

        private void StartServer()
        {
            if (serverStarted) return;
            serverStarted = true;
            var thread = new Thread(() =>
            {
                try
                {
                    var listener = new TcpListener(IPAddress.Loopback, Port);
                    listener.Start();
                    while (true)
                    {
                        var client = listener.AcceptTcpClient();
                        ThreadPool.QueueUserWorkItem(_ => HandleClient(client));
                    }
                }
                catch { }
            });
            thread.IsBackground = true;
            thread.Start();
        }

        private void HandleClient(TcpClient client)
        {
            try
            {
                using (client)
                using (var stream = client.GetStream())
                {
                    var request = ReadRequest(stream);
                    if (request == null) return;
                    var firstLine = request.Value.Key;
                    var body = request.Value.Value;
                    if (firstLine.StartsWith("GET /api/ping"))
                    {
                        WriteJson(stream, "{\"ok\":true,\"app\":\"gallery-desktop\"}");
                        return;
                    }
                    if (firstLine.StartsWith("GET / "))
                    {
                        WriteHtml(stream, BuildPageHtml());
                        return;
                    }
                    if (firstLine.StartsWith("GET /api/image"))
                    {
                        var imageUrl = QueryValue(firstLine, "url");
                        if (string.IsNullOrWhiteSpace(imageUrl) || !Uri.IsWellFormedUriString(imageUrl, UriKind.Absolute))
                        {
                            WriteJson(stream, "{\"ok\":false,\"error\":\"invalid image\"}", 400);
                            return;
                        }
                        var image = FetchImage(imageUrl);
                        if (image == null || image.Length == 0)
                        {
                            WriteJson(stream, "{\"ok\":false,\"error\":\"image failed\"}", 502);
                            return;
                        }
                        WriteBinary(stream, image, ContentType(image));
                        return;
                    }
                    if (firstLine.StartsWith("GET /api/command"))
                    {
                        lastClientPollUtc = DateTime.UtcNow;
                        string command = "";
                        var clientId = QueryValue(firstLine, "clientId");
                        lock (commandLock)
                        {
                            if (string.IsNullOrEmpty(activeClientId) ||
                                string.Equals(clientId, activeClientId, StringComparison.Ordinal))
                            {
                                if (pendingReclassify.Count > 0)
                                {
                                    command = pendingReclassify.Dequeue();
                                }
                                else
                                {
                                    command = pendingCommand;
                                    pendingCommand = "";
                                }
                            }
                        }
                        WriteJson(stream, "{\"ok\":true,\"command\":" + (string.IsNullOrEmpty(command) ? "null" : command) + "}");
                        return;
                    }
                    if (firstLine.StartsWith("POST /api/official-url"))
                    {
                        try
                        {
                            var data = json.Deserialize<Dictionary<string, object>>(body);
                            var requestId = data.ContainsKey("requestId") ? Convert.ToString(data["requestId"]) : "";
                            var url = data.ContainsKey("url") ? Convert.ToString(data["url"]) : "";
                            var error = data.ContainsKey("error") ? Convert.ToString(data["error"]) : "";
                            if (!string.IsNullOrWhiteSpace(requestId))
                            {
                                lock (officialLock)
                                {
                                    officialResults[requestId] = string.IsNullOrWhiteSpace(url) ? "ERROR:" + error : url;
                                }
                            }
                        }
                        catch { }
                        WriteJson(stream, "{\"ok\":true}");
                        return;
                    }
                    if (firstLine.StartsWith("POST /api/magazine-ack"))
                    {
                        magazineAckUtc = DateTime.UtcNow;
                        WriteJson(stream, "{\"ok\":true}");
                        return;
                    }
                    if (firstLine.StartsWith("POST /api/magazine-result"))
                    {
                        if (body.IndexOf("\"partial\":true", StringComparison.Ordinal) >= 0)
                        {
                            // Partial result: keep waiting for the final one.
                            magazinePartialUtc = DateTime.UtcNow;
                        }
                        else
                        {
                            magazineAnswered = true;
                        }
                        BeginInvoke((Action)(() =>
                        {
                            try
                            {
                                webView.CoreWebView2.ExecuteScriptAsync(
                                    "window.applyMagazineResults(" + body + ");"
                                );
                            }
                            catch { }
                        }));
                        WriteJson(stream, "{\"ok\":true}");
                        return;
                    }
                    if (firstLine.StartsWith("POST /api/hydrate-result"))
                    {
                        try { MergeHydratedGalleryIntoSnapshot(body); } catch { }
                        BeginInvoke((Action)(() =>
                        {
                            try
                            {
                                webView.CoreWebView2.ExecuteScriptAsync(
                                    "window.applyHydratedGallery(" + body + ");"
                                );
                            }
                            catch { }
                        }));
                        WriteJson(stream, "{\"ok\":true}");
                        return;
                    }
                    if (firstLine.StartsWith("POST /api/load"))
                    {
                        BeginInvoke((Action)(() => PushPayload(body)));
                        WriteJson(stream, "{\"ok\":true}");
                        return;
                    }
                    WriteJson(stream, "{\"ok\":false,\"error\":\"not found\"}", 404);
                }
            }
            catch (Exception ex)
            {
                try { WriteJson(client.GetStream(), "{\"ok\":false,\"error\":\"" + Escape(ex.Message) + "\"}", 500); } catch { }
            }
        }

        private KeyValuePair<string, string>? ReadRequest(NetworkStream stream)
        {
            var buffer = new List<byte>();
            var one = new byte[1];
            while (buffer.Count < 65536)
            {
                int read = stream.Read(one, 0, 1);
                if (read <= 0) return null;
                buffer.Add(one[0]);
                int count = buffer.Count;
                if (count >= 4 && buffer[count - 4] == 13 && buffer[count - 3] == 10 && buffer[count - 2] == 13 && buffer[count - 1] == 10) break;
            }
            var headerText = Encoding.UTF8.GetString(buffer.ToArray());
            var firstLine = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None)[0];
            int contentLength = 0;
            foreach (var line in headerText.Split(new[] { "\r\n" }, StringSplitOptions.None))
            {
                if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase))
                    int.TryParse(line.Substring(15).Trim(), out contentLength);
            }
            var bodyBytes = new byte[contentLength];
            int offset = 0;
            while (offset < contentLength)
            {
                int read = stream.Read(bodyBytes, offset, contentLength - offset);
                if (read <= 0) break;
                offset += read;
            }
            return new KeyValuePair<string, string>(firstLine, Encoding.UTF8.GetString(bodyBytes, 0, offset));
        }

        private static string QueryValue(string firstLine, string key)
        {
            int queryIndex = firstLine.IndexOf('?');
            if (queryIndex < 0) return "";
            var query = firstLine.Substring(queryIndex + 1);
            int space = query.IndexOf(' ');
            if (space >= 0) query = query.Substring(0, space);
            foreach (var part in query.Split('&'))
            {
                int eq = part.IndexOf('=');
                if (eq < 0) continue;
                if (string.Equals(part.Substring(0, eq), key, StringComparison.OrdinalIgnoreCase))
                    return Uri.UnescapeDataString(part.Substring(eq + 1));
            }
            return "";
        }

        private static string CoverCachePath(string url)
        {
            using (var sha = SHA256.Create())
            {
                var hash = sha.ComputeHash(Encoding.UTF8.GetBytes(url ?? ""));
                return Path.Combine(
                    CoverCacheDirectory,
                    BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant() + ".img"
                );
            }
        }

        private static bool TryReadCoverCache(string url, out byte[] data)
        {
            data = null;
            try
            {
                var path = CoverCachePath(url);
                if (!File.Exists(path)) return false;
                var lastWrite = File.GetLastWriteTimeUtc(path);
                if (DateTime.UtcNow - lastWrite > CoverCacheTtl)
                {
                    try { File.Delete(path); } catch { }
                    return false;
                }
                data = File.ReadAllBytes(path);
                return data != null && data.Length > 0;
            }
            catch
            {
                return false;
            }
        }

        private static void WriteCoverCache(string url, byte[] data)
        {
            if (data == null || data.Length == 0) return;
            try
            {
                Directory.CreateDirectory(CoverCacheDirectory);
                var path = CoverCachePath(url);
                var temp = path + ".tmp" + Guid.NewGuid().ToString("N");
                File.WriteAllBytes(temp, data);
                if (File.Exists(path)) File.Delete(path);
                File.Move(temp, path);
            }
            catch
            {
                /* cover cache is best-effort */
            }
        }

        private static void SweepCoverCache()
        {
            lock (CoverCacheSweepLock)
            {
                if (DateTime.UtcNow - lastCoverCacheSweepUtc < TimeSpan.FromHours(1)) return;
                lastCoverCacheSweepUtc = DateTime.UtcNow;
                try
                {
                    Directory.CreateDirectory(CoverCacheDirectory);
                    var now = DateTime.UtcNow;
                    long total = 0;
                    var alive = new List<FileInfo>();
                    foreach (var file in new DirectoryInfo(CoverCacheDirectory).GetFiles("*.img"))
                    {
                        if (now - file.LastWriteTimeUtc > CoverCacheTtl)
                        {
                            try { file.Delete(); } catch { }
                            continue;
                        }
                        total += file.Length;
                        alive.Add(file);
                    }
                    if (total > CoverCacheLimitBytes)
                    {
                        foreach (var file in alive.OrderBy(f => f.LastWriteTimeUtc))
                        {
                            if (total <= CoverCacheLimitBytes) break;
                            var length = file.Length;
                            try
                            {
                                file.Delete();
                                total -= length;
                            }
                            catch { }
                        }
                    }
                }
                catch
                {
                    /* cover cache is best-effort */
                }
            }
        }

        private static byte[] FetchImage(string url)
        {
            byte[] cached;
            if (ImageCache.TryGetValue(url, out cached)) return cached;

            SweepCoverCache();
            if (TryReadCoverCache(url, out cached))
            {
                ImageCache[url] = cached;
                return cached;
            }

            ImageFetchLimiter.Wait();
            try
            {
            if (ImageCache.TryGetValue(url, out cached)) return cached;

            var candidates = new List<string> { url };
            if (url.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase))
            {
                var stem = url.Substring(0, url.Length - 4);
                candidates.Add(stem + ".webp");
                candidates.Add(stem + ".png");
            }
            else if (url.EndsWith(".jpeg", StringComparison.OrdinalIgnoreCase))
            {
                var stem = url.Substring(0, url.Length - 5);
                candidates.Add(stem + ".jpg");
                candidates.Add(stem + ".webp");
            }
            else if (url.EndsWith(".webp", StringComparison.OrdinalIgnoreCase))
            {
                // nhentai search thumbnails are webp only; probing .jpg/.png
                // creates extra failing requests and worsens CDN throttling.
                if (url.IndexOf("nhentai.net", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    var stem = url.Substring(0, url.Length - 5);
                    candidates.Add(stem + ".jpg");
                    candidates.Add(stem + ".png");
                }
            }
            else if (url.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
            {
                var stem = url.Substring(0, url.Length - 4);
                candidates.Add(stem + ".jpg");
                candidates.Add(stem + ".webp");
            }
            if (url.EndsWith(".webp.webp", StringComparison.OrdinalIgnoreCase))
                candidates.Add(url.Substring(0, url.Length - 5));
            if (url.Contains("/cover."))
                candidates.Add(url.Replace("/cover.", "/thumb."));
            if (url.Contains("/thumb."))
            {
                var thumbBase = Regex.Match(
                    url,
                    @"^(https?://[^/]+/galleries/\d+/)thumb\.",
                    RegexOptions.IgnoreCase
                );
                if (thumbBase.Success && url.IndexOf("nhentai.net", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    var stem = thumbBase.Groups[1].Value;
                    candidates.Add(stem + "1t.webp");
                    candidates.Add(stem + "1t.jpg");
                }
                candidates.Add(url.Replace("/thumb.", "/cover."));
            }

            using (var http = CreateHttpClient())
            {
                http.Timeout = TimeSpan.FromSeconds(8);
                var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var candidate in candidates.Distinct())
                {
                    if (!seen.Add(candidate)) continue;
                    var attempts = candidate == url ? 3 : 1;
                    for (var attempt = 0; attempt < attempts; attempt++)
                    {
                        try
                        {
                            using (var request = new HttpRequestMessage(HttpMethod.Get, candidate))
                            {
                                string host = new Uri(candidate).Host;
                                if (host.Contains("nhentai"))
                                    request.Headers.Referrer = new Uri("https://nhentai.net/");
                                else if (host.Contains("zeri-m.monster"))
                                    request.Headers.Referrer = new Uri("https://zeri-m.monster/");
                                else if (host.Contains("hanimeone"))
                                    request.Headers.Referrer = new Uri("https://hanimeone.me/");
                                else if (host.Contains("hentaizap"))
                                    request.Headers.Referrer = new Uri("https://hentaizap.com/");
                                else
                                    request.Headers.Referrer = new Uri("https://nhentai.net/");
                                request.Headers.TryAddWithoutValidation("Accept", "image/avif,image/webp,image/*,*/*;q=0.8");
                                using (var response = http.SendAsync(request).GetAwaiter().GetResult())
                                {
                                    if (!response.IsSuccessStatusCode) break;
                                    var data = response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult();
                                    if (data.Length > 0)
                                    {
                                        if (ImageCache.Count >= ImageCacheLimit)
                                        {
                                            foreach (var key in ImageCache.Keys.Take(100))
                                            {
                                                byte[] removed;
                                                ImageCache.TryRemove(key, out removed);
                                            }
                                        }
                                        ImageCache[url] = data;
                                        WriteCoverCache(url, data);
                                        return data;
                                    }
                                    break;
                                }
                            }
                        }
                        catch { }
                        if (attempt + 1 < attempts) Thread.Sleep(500);
                    }
                }
            }
            return null;
            }
            finally
            {
                ImageFetchLimiter.Release();
            }
        }

        private static string ContentType(byte[] data)
        {
            if (data.Length > 4 && data[0] == 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47) return "image/png";
            if (data.Length > 4 && data[0] == 0x47 && data[1] == 0x49 && data[2] == 0x46) return "image/gif";
            if (data.Length > 12 && Encoding.ASCII.GetString(data, 8, 4) == "WEBP") return "image/webp";
            if (data.Length > 12 && Encoding.ASCII.GetString(data, 4, 4) == "ftyp") return "image/avif";
            return "image/jpeg";
        }

        private readonly Dictionary<string, Dictionary<string, object>> zeriMetaCache =
            new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
        private bool zeriMetaCacheLoaded;

        private string ZeriMetaCachePath
        {
            get
            {
                return Path.Combine(
                    Path.GetDirectoryName(Application.ExecutablePath),
                    "zeri-meta-cache.json");
            }
        }

        private void LoadZeriMetaCache()
        {
            if (zeriMetaCacheLoaded) return;
            zeriMetaCacheLoaded = true;
            try
            {
                if (!File.Exists(ZeriMetaCachePath)) return;
                var raw = File.ReadAllText(ZeriMetaCachePath);
                if (string.IsNullOrWhiteSpace(raw)) return;
                var parsed = json.Deserialize<Dictionary<string, object>>(raw);
                if (parsed == null) return;
                foreach (var pair in parsed)
                {
                    var meta = pair.Value as Dictionary<string, object>;
                    if (meta == null) continue;
                    zeriMetaCache[pair.Key] = meta;
                    if (!pair.Key.StartsWith("id:") && !pair.Key.StartsWith("c:"))
                        zeriMetaCache["id:" + pair.Key] = meta;
                }
                LogZeriEnrich("cache-loaded=" + zeriMetaCache.Count);
            }
            catch (Exception ex)
            {
                LogZeriEnrich("cache-load-error " + ex.Message);
            }
        }

        private void SaveZeriMetaCache()
        {
            try
            {
                File.WriteAllText(ZeriMetaCachePath, json.Serialize(zeriMetaCache));
            }
            catch { }
        }
        private readonly HttpClient zeriHttp = CreateZeriHttpClient();

        private volatile bool nhentaiEnrichRunning;
        private volatile bool nhentaiHydrateManual;
        private DateTime nhentaiLastEnrichUtc = DateTime.MinValue;
        private Dictionary<string, object> nhentaiPendingEnrich;
        private Dictionary<string, object> nhentaiLatestPayload;
        private DateTime nhentaiAutoEnrichDueUtc = DateTime.MinValue;
        private bool nhentaiAutoEnrichDelayRunning;
        private Dictionary<string, Dictionary<string, object>> nhentaiMetaCache;
        private bool nhentaiMetaCacheLoaded;
        private string lastPayloadRaw = "";
        private static readonly HttpClient nhentaiHttp = CreateNhentaiHttpClient();

        private static HttpClient CreateNhentaiHttpClient()
        {
            var client = new HttpClient();
            client.Timeout = TimeSpan.FromSeconds(20);
            client.DefaultRequestHeaders.TryAddWithoutValidation(
                "User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36");
            client.DefaultRequestHeaders.TryAddWithoutValidation("Accept", "application/json");
            return client;
        }

        private string NhentaiMetaCachePath()
        {
            return Path.Combine(
                Path.GetDirectoryName(Application.ExecutablePath) ?? ".",
                "nhentai-meta-cache.json");
        }

        private void EnsureNhentaiMetaCache()
        {
            if (nhentaiMetaCacheLoaded) return;
            nhentaiMetaCacheLoaded = true;
            try
            {
                var file = NhentaiMetaCachePath();
                if (!File.Exists(file)) return;
                var parsed = json.Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
                if (parsed == null) return;
                var map = new Dictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
                foreach (var pair in parsed)
                {
                    var meta = pair.Value as Dictionary<string, object>;
                    if (meta != null) map[pair.Key] = meta;
                }
                nhentaiMetaCache = map;
            }
            catch
            {
                nhentaiMetaCache = new Dictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
            }
        }

        private void SaveNhentaiMetaCache()
        {
            try
            {
                if (nhentaiMetaCache == null) return;
                File.WriteAllText(
                    NhentaiMetaCachePath(),
                    json.Serialize(nhentaiMetaCache),
                    new UTF8Encoding(false));
            }
            catch { }
        }

        private static List<string> NhentaiStringList(Dictionary<string, object> gallery, string key)
        {
            var result = new List<string>();
            try
            {
                object raw;
                if (gallery == null || !gallery.TryGetValue(key, out raw) || raw == null) return result;
                var items = raw as System.Collections.IEnumerable;
                if (items == null || raw is string) return result;
                foreach (var item in items)
                {
                    var text = Convert.ToString(item);
                    if (!string.IsNullOrWhiteSpace(text)) result.Add(text);
                }
            }
            catch { }
            return result;
        }

        private static List<Dictionary<string, object>> NhentaiDictList(
            Dictionary<string, object> gallery,
            string key)
        {
            var result = new List<Dictionary<string, object>>();
            try
            {
                object raw;
                if (gallery == null || !gallery.TryGetValue(key, out raw) || raw == null) return result;
                var items = raw as System.Collections.IEnumerable;
                if (items == null || raw is string) return result;
                foreach (var item in items)
                {
                    var dict = item as Dictionary<string, object>;
                    if (dict != null) result.Add(dict);
                }
            }
            catch { }
            return result;
        }

        private static bool NhentaiFlag(Dictionary<string, object> gallery, string key)
        {
            try
            {
                object raw;
                if (gallery == null || !gallery.TryGetValue(key, out raw) || raw == null) return false;
                if (raw is bool) return (bool)raw;
                var text = Convert.ToString(raw);
                return string.Equals(text, "true", StringComparison.OrdinalIgnoreCase) || text == "1";
            }
            catch
            {
                return false;
            }
        }

        private static bool IsPlaceholderLanguage(string value)
        {
            switch ((value ?? "").Trim().ToLowerInvariant())
            {
                case "":
                case "unknown":
                case "other":
                case "mixed":
                case "translated":
                case "raw":
                case "textless":
                    return true;
                default:
                    return false;
            }
        }

        private static bool NhentaiNeedsHydration(Dictionary<string, object> gallery)
        {
            if (gallery == null) return false;
            if (NhentaiFlag(gallery, "relatedSource")) return false;
            if (NhentaiFlag(gallery, "hydrated")) return false;
            var tags = NhentaiDictList(gallery, "tags");
            var languages = NhentaiStringList(gallery, "languages");
            var pages = ToIntValue(gallery.ContainsKey("pages") ? gallery["pages"] : null);
            // "unknown"/"translated"/... are UI placeholders, not real language
            // data; treating them as hydration completed made the desktop pass
            // skip candidates the browser had not hydrated yet.
            var hasRealLanguage = languages.Any((language) => !IsPlaceholderLanguage(language));
            // nhentai sometimes genuinely has no artist tag (the creator is only
            // in the title). Once detail tags exist, a missing artist cannot be
            // fetched again; keeping such galleries in the queue caused endless
            // "补全完成 → 又开始补全" passes.
            return pages <= 0 || !hasRealLanguage || tags.Count == 0;
        }

        private static IEnumerable<Dictionary<string, object>> NhentaiPayloadGalleries(
            Dictionary<string, object> data)
        {
            var keys = new[]
            {
                "translations", "compilations", "series", "highRelated", "related",
                "lowRelated", "sameAuthor", "titleOnly", "magazineIssues",
                "authorMagazineIssues",
            };
            foreach (var key in keys)
            {
                object raw;
                if (data == null || !data.TryGetValue(key, out raw) || raw == null) continue;
                var items = raw as System.Collections.IEnumerable;
                if (items == null || raw is string) continue;
                foreach (var item in items)
                {
                    var gallery = item as Dictionary<string, object>;
                    if (gallery == null) continue;
                    yield return gallery;
                    object variantsRaw;
                    if (gallery.TryGetValue("seriesVariants", out variantsRaw))
                    {
                        var variants = variantsRaw as System.Collections.IEnumerable;
                        if (variants != null && !(variantsRaw is string))
                        {
                            foreach (var variantItem in variants)
                            {
                                var variant = variantItem as Dictionary<string, object>;
                                if (variant != null) yield return variant;
                            }
                        }
                    }
                }
            }
        }

        /// <summary>Merge one gallery's metadata into every bucket copy with the
        /// same id (sameAuthor/lowRelated can hold duplicate dictionaries).</summary>
        private static int MergeNhentaiMetaIntoAllCopies(
            Dictionary<string, object> data,
            string id,
            Dictionary<string, object> meta)
        {
            var merged = 0;
            foreach (var copy in NhentaiPayloadGalleries(data))
            {
                var copyId = Convert.ToString(copy.ContainsKey("id") ? copy["id"] : "");
                if (!string.Equals(copyId, id, StringComparison.Ordinal)) continue;
                foreach (var pair in meta) copy[pair.Key] = pair.Value;
                copy["hydrated"] = true;
                merged += 1;
            }
            return merged;
        }

        /// <summary>Merge cached nhentai metadata before the enrichment target
        /// count is computed; otherwise every browser re-post looks like a new
        /// batch of unhydrated galleries and triggers another full pass.</summary>
        private void ApplyNhentaiMetaCache(Dictionary<string, object> data)
        {
            try
            {
                if (data == null) return;
                EnsureNhentaiMetaCache();
                if (nhentaiMetaCache == null || nhentaiMetaCache.Count == 0) return;
                foreach (var gallery in NhentaiPayloadGalleries(data))
                {
                    var id = Convert.ToString(gallery.ContainsKey("id") ? gallery["id"] : "");
                    if (string.IsNullOrWhiteSpace(id)) continue;
                    Dictionary<string, object> meta;
                    if (!nhentaiMetaCache.TryGetValue(id, out meta) || meta == null) continue;
                    foreach (var pair in meta) gallery[pair.Key] = pair.Value;
                    gallery["hydrated"] = true;
                }
            }
            catch { }
        }

        private void QueueNhentaiEnrichment(Dictionary<string, object> data, bool force)
        {
            if (data == null) return;
            var source = data.ContainsKey("source") ? Convert.ToString(data["source"]) : "";
            if (!string.Equals(source, "nhentai", StringComparison.OrdinalIgnoreCase)) return;
            if (!force)
            {
                // Let the browser finish its own hydration first; only take over
                // when it reported no remaining work (or stopped early).
                var remaining = ToIntValue(
                    data.ContainsKey("hydrateRemaining") ? data["hydrateRemaining"] : null);
                if (remaining > 0) return;
                // Browser is in rate-limit backoff: a desktop pass would spend
                // the same nhentai quota and make the 429 window longer.
                var retryAt = ToLongValue(
                    data.ContainsKey("hydrateRetryAt") ? data["hydrateRetryAt"] : null);
                if (retryAt > DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()) return;
                // Two payloads arriving back-to-back triggered two identical
                // enrich passes; skip the immediate duplicate unless forced.
                if (DateTime.UtcNow - nhentaiLastEnrichUtc < TimeSpan.FromSeconds(3)) return;
            }
            var targets = NhentaiPayloadGalleries(data).Count(NhentaiNeedsHydration);
            if (targets == 0 && !force) return;
            if (!force)
            {
                // If the browser already finished its own hydration batch, let
                // it own the visible state. Auto enrichment may still be useful
                // for missing metadata, but it must not race the browser and
                // flip "收集完成" back to "补全中".
                var finished = data.ContainsKey("hydrateFinished") &&
                               data["hydrateFinished"] is bool b && b;
                var browserDone = ToIntValue(
                    data.ContainsKey("hydrateDone") ? data["hydrateDone"] : null);
                if (finished && browserDone > 0) return;
                // Give the browser a short window to start hydration before
                // desktop takes over as a fallback.
                var now = DateTime.UtcNow;
                if (now < nhentaiAutoEnrichDueUtc)
                {
                    nhentaiPendingEnrich = data;
                    return;
                }
                if (!nhentaiAutoEnrichDelayRunning)
                {
                    nhentaiAutoEnrichDelayRunning = true;
                    nhentaiAutoEnrichDueUtc = now.AddSeconds(5);
                    Task.Run(async () =>
                    {
                        try
                        {
                            await Task.Delay(5000);
                        }
                        finally
                        {
                            nhentaiAutoEnrichDelayRunning = false;
                        }
                        var latest = nhentaiLatestPayload;
                        if (latest != null) QueueNhentaiEnrichment(latest, false);
                    });
                }
                return;
            }
            nhentaiPendingEnrich = data;
            if (nhentaiEnrichRunning) return;
            nhentaiEnrichRunning = true;
            Task.Run(async () =>
            {
                try
                {
                    while (true)
                    {
                        var next = Interlocked.Exchange(ref nhentaiPendingEnrich, null);
                        if (next == null) break;
                        var wasManual = nhentaiHydrateManual;
                        nhentaiHydrateManual = false;
                        await EnrichNhentaiPassAsync(next, targets, wasManual);
                    }
                }
                catch (Exception ex)
                {
                    LogZeriEnrich("nh-enrich loop-error " + ex.GetType().Name + ": " + ex.Message);
                }
                finally
                {
                    nhentaiEnrichRunning = false;
                    EnableHydrateButton();
                }
            });
        }

        private async Task EnrichNhentaiPassAsync(
            Dictionary<string, object> data,
            int knownTargets,
            bool manual)
        {
            EnsureNhentaiMetaCache();
            var currentId = "";
            try
            {
                var current = data.ContainsKey("current") ? data["current"] as Dictionary<string, object> : null;
                if (current != null && current.ContainsKey("id")) currentId = Convert.ToString(current["id"]);
            }
            catch { }
            // The same work can sit in both sameAuthor and lowRelated; dedupe by
            // source:id so one enrichment pass does not process it twice.
            var seenTargets = new HashSet<string>(StringComparer.Ordinal);
            var targets = NhentaiPayloadGalleries(data)
                .Where((gallery) => NhentaiNeedsHydration(gallery))
                .Where((gallery) => Convert.ToString(gallery.ContainsKey("id") ? gallery["id"] : "") != currentId)
                .Where((gallery) => seenTargets.Add(
                    Convert.ToString(gallery.ContainsKey("source") ? gallery["source"] : "") + ":" +
                    Convert.ToString(gallery.ContainsKey("id") ? gallery["id"] : "")))
                .Take(120)
                .ToList();
            if (targets.Count == 0)
            {
                UpdateDesktopHydrateStatus(0, 0, false, manual);
                EnableHydrateButton();
                return;
            }
            LogZeriEnrich("nh-enrich targets=" + targets.Count + " total=" + knownTargets);
            SetDesktopStatus("桌面端补全中… " + targets.Count + " 条");
            var done = 0;
            var changed = 0;
            var hydratedForBrowser = new List<object>();
            var consecutiveRateLimit = 0;
            var rateLimitedPaused = false;
            foreach (var gallery in targets)
            {
                var id = Convert.ToString(gallery.ContainsKey("id") ? gallery["id"] : "");
                if (string.IsNullOrWhiteSpace(id)) continue;
                Dictionary<string, object> meta = null;
                if (nhentaiMetaCache != null && nhentaiMetaCache.ContainsKey(id))
                {
                    meta = nhentaiMetaCache[id];
                    // Older cache entries were stored without page URLs; refetch them.
                    if (NhentaiStringList(meta, "pageUrls").Count == 0) meta = null;
                }
                else
                {
                    var outcome = await FetchNhentaiMetaAsync(id);
                    if (outcome.RateLimited)
                    {
                        consecutiveRateLimit += 1;
                        SetDesktopStatus("补全因限流暂停（稍后重试）");
                        LogZeriEnrich("nh-enrich rate-limited id=" + id);
                        if (consecutiveRateLimit >= 2)
                        {
                            rateLimitedPaused = true;
                            break;
                        }
                        await Task.Delay(5000);
                        continue;
                    }
                    consecutiveRateLimit = 0;
                    if (outcome.Meta == null)
                    {
                        LogZeriEnrich("nh-enrich fetch-fail id=" + id + " " + outcome.Error);
                        done += 1;
                        continue;
                    }
                    meta = outcome.Meta;
                    if (nhentaiMetaCache == null)
                        nhentaiMetaCache = new Dictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
                    nhentaiMetaCache[id] = meta;
                }
                var updatedCopies = MergeNhentaiMetaIntoAllCopies(data, id, meta);
                if (updatedCopies == 0)
                {
                    foreach (var pair in meta) gallery[pair.Key] = pair.Value;
                    gallery["hydrated"] = true;
                    updatedCopies = 1;
                }
                changed += updatedCopies;
                done += 1;
                hydratedForBrowser.Add(new { id, gallery = meta });
                if (changed % 5 == 0)
                {
                    RenderNhentaiPayload(data);
                    SetDesktopStatus("桌面端补全中… " + done + "/" + targets.Count);
                }
                await Task.Delay(350);
            }
            SaveNhentaiMetaCache();
            RenderNhentaiPayload(data);
            var remaining = NhentaiPayloadGalleries(data).Count(NhentaiNeedsHydration);
            UpdateDesktopHydrateStatus(done, remaining, rateLimitedPaused, manual);
            nhentaiLastEnrichUtc = DateTime.UtcNow;
            LogZeriEnrich("nh-enrich done=" + done + " changed=" + changed + " remaining=" + remaining + " cache=" + (nhentaiMetaCache == null ? 0 : nhentaiMetaCache.Count));
            if (manual && hydratedForBrowser.Count > 0)
            {
                // Browser couldn't ack the hydrate command; after this desktop
                // fallback, send the metadata back so the page can merge it and
                // clear its pending list instead of hydrating the same ids again.
                lock (commandLock)
                {
                    pendingCommand = json.Serialize(new
                    {
                        action = "sync-hydrated",
                        galleries = hydratedForBrowser,
                    });
                }
            }
            EnableHydrateButton();
        }

        private sealed class NhentaiFetchOutcome
        {
            public Dictionary<string, object> Meta;
            public bool RateLimited;
            public string Error;
        }

        private async Task<NhentaiFetchOutcome> FetchNhentaiMetaAsync(string id)
        {
            var outcome = new NhentaiFetchOutcome();
            var url = "https://nhentai.net/api/v2/galleries/" + Uri.EscapeDataString(id);
            for (var attempt = 0; attempt < 3; attempt += 1)
            {
                try
                {
                    using (var response = await nhentaiHttp.GetAsync(url))
                    {
                        if ((int)response.StatusCode == 429 || (int)response.StatusCode == 403)
                        {
                            outcome.RateLimited = true;
                            outcome.Error = "HTTP " + (int)response.StatusCode;
                            await Task.Delay(4000);
                            continue;
                        }
                        if (!response.IsSuccessStatusCode)
                        {
                            outcome.Error = "HTTP " + (int)response.StatusCode;
                            await Task.Delay(800);
                            continue;
                        }
                        var text = await response.Content.ReadAsStringAsync();
                        var data = json.Deserialize<Dictionary<string, object>>(text);
                        outcome.Meta = BuildNhentaiMeta(data);
                        if (outcome.Meta == null) outcome.Error = "parse-fail";
                        return outcome;
                    }
                }
                catch (Exception ex)
                {
                    outcome.Error = ex.GetType().Name + ": " + ex.Message;
                    await Task.Delay(800);
                }
            }
            return outcome;
        }

        private Dictionary<string, object> BuildNhentaiMeta(Dictionary<string, object> data)
        {
            if (data == null) return null;
            var meta = new Dictionary<string, object>();
            var tags = new List<Tag>();
            var artists = new List<string>();
            var languages = new List<string>();
            try
            {
                object tagsRaw;
                if (data.TryGetValue("tags", out tagsRaw))
                {
                    var items = tagsRaw as System.Collections.IEnumerable;
                    if (items != null && !(tagsRaw is string))
                    {
                        foreach (var item in items)
                        {
                            var tagDict = item as Dictionary<string, object>;
                            if (tagDict == null) continue;
                            var tag = new Tag
                            {
                                id = ToIntValue(tagDict.ContainsKey("id") ? tagDict["id"] : null),
                                type = Convert.ToString(tagDict.ContainsKey("type") ? tagDict["type"] : ""),
                                name = Convert.ToString(tagDict.ContainsKey("name") ? tagDict["name"] : ""),
                                slug = Convert.ToString(tagDict.ContainsKey("slug") ? tagDict["slug"] : ""),
                                url = Convert.ToString(tagDict.ContainsKey("url") ? tagDict["url"] : ""),
                            };
                            if (string.IsNullOrWhiteSpace(tag.name)) continue;
                            tags.Add(tag);
                            if (tag.type == "artist") artists.Add(tag.name);
                            else if (tag.type == "language") languages.Add(tag.name);
                        }
                    }
                }
                var pages = ToIntValue(data.ContainsKey("num_pages") ? data["num_pages"] : null);
                var mediaId = Convert.ToString(data.ContainsKey("media_id") ? data["media_id"] : "");
                var pageUrls = new List<string>();
                var coverUrl = "";
                try
                {
                    // v2: top-level "pages" entries carry a ready "path".
                    object pagesRaw;
                    if (data.TryGetValue("pages", out pagesRaw))
                    {
                        var items = pagesRaw as System.Collections.IEnumerable;
                        if (items != null && !(pagesRaw is string))
                        {
                            foreach (var item in items)
                            {
                                var page = item as Dictionary<string, object>;
                                var pagePath = page != null && page.ContainsKey("path") ? Convert.ToString(page["path"]) : "";
                                if (!string.IsNullOrWhiteSpace(pagePath))
                                    pageUrls.Add("https://i.nhentai.net/" + pagePath.TrimStart('/'));
                            }
                        }
                    }
                    // legacy: images.pages
                    if (pageUrls.Count == 0)
                    {
                        object imagesRaw;
                        if (data.TryGetValue("images", out imagesRaw))
                        {
                            var images = imagesRaw as Dictionary<string, object>;
                            object legacyPagesRaw;
                            if (images != null && images.TryGetValue("pages", out legacyPagesRaw))
                            {
                                var items = legacyPagesRaw as System.Collections.IEnumerable;
                                if (items != null && !(legacyPagesRaw is string))
                                {
                                    var index = 0;
                                    foreach (var item in items)
                                    {
                                        var page = item as Dictionary<string, object>;
                                        var type = page != null && page.ContainsKey("t") ? Convert.ToString(page["t"]) : "j";
                                        var ext = "jpg";
                                        if (type == "p") ext = "png";
                                        else if (type == "g") ext = "gif";
                                        else if (type == "w") ext = "webp";
                                        index += 1;
                                        pageUrls.Add("https://i.nhentai.net/galleries/" + mediaId + "/" + index + "." + ext);
                                    }
                                }
                            }
                        }
                    }
                    object coverRaw;
                    if (data.TryGetValue("cover", out coverRaw))
                    {
                        var cover = coverRaw as Dictionary<string, object>;
                        if (cover != null && cover.ContainsKey("path"))
                        {
                            var coverPath = Convert.ToString(cover["path"]);
                            if (!string.IsNullOrWhiteSpace(coverPath))
                                coverUrl = "https://t.nhentai.net/" + coverPath.TrimStart('/');
                        }
                    }
                }
                catch { }
                meta["artists"] = artists;
                meta["tags"] = tags;
                meta["languages"] = languages;
                meta["pages"] = pages;
                meta["media_id"] = mediaId;
                meta["pageUrls"] = pageUrls;
                meta["coverUrl"] = string.IsNullOrEmpty(coverUrl)
                    ? "https://t.nhentai.net/galleries/" + mediaId + "/cover.jpg"
                    : coverUrl;
                return meta;
            }
            catch
            {
                return null;
            }
        }

        private void RenderNhentaiPayload(Dictionary<string, object> data)
        {
            string raw;
            try { raw = json.Serialize(data); }
            catch { return; }
            lastPayloadRaw = raw;
            try
            {
                File.WriteAllText(
                    Path.Combine(Path.GetDirectoryName(Application.ExecutablePath) ?? ".", "last-payload.json"),
                    raw);
            }
            catch { }
            try
            {
                BeginInvoke((Action)(() =>
                {
                    try { webView.CoreWebView2.ExecuteScriptAsync("window.renderData(" + raw + ");"); }
                    catch { }
                }));
            }
            catch { }
        }

        private void SetDesktopStatus(string text)
        {
            try
            {
                BeginInvoke((Action)(() =>
                {
                    try
                    {
                        webView.CoreWebView2.ExecuteScriptAsync(
                            "window.setStatus(" + json.Serialize(text) + ");");
                    }
                    catch { }
                }));
            }
            catch { }
        }

        private void EnableHydrateButton()
        {
            try
            {
                BeginInvoke((Action)(() =>
                {
                    try
                    {
                        webView.CoreWebView2.ExecuteScriptAsync(
                            "var b=document.getElementById('hydrate');if(b){b.disabled=false;b.textContent='继续补全';}" +
                            "if(typeof clearBridgeCommandWatchdog==='function')clearBridgeCommandWatchdog();");
                    }
                    catch { }
                }));
            }
            catch { }
        }

        private void UpdateDesktopHydrateStatus(
            int done,
            int remaining,
            bool rateLimited,
            bool manual)
        {
            // Let the page-side state machine decide between "busy" and "done";
            // setting collectState('ok') here made the UI claim completion while
            // the browser hydration queue was still running.
            string statusText;
            if (rateLimited)
            {
                statusText = "桌面补全因限流暂停（剩余 " + remaining + " 条）";
            }
            else if (remaining > 0)
            {
                statusText = "桌面补全完成 " + done + " 条，剩余 " + remaining + " 条";
            }
            else if (done == 0)
            {
                statusText = "桌面端无需补全";
            }
            else
            {
                statusText = "桌面补全完成（" + done + " 条）";
            }
            // The enrichment loop only updates the bottom status every 5 items;
            // without this final write it stayed at e.g. "10/11" after finishing.
            SetDesktopStatus(statusText);
            try
            {
                var script =
                    "(function(){try{" +
                    "if(typeof window.updateDesktopHydrateStatus==='function'){" +
                    "window.updateDesktopHydrateStatus(" + done + "," + remaining + "," +
                    (rateLimited ? "true" : "false") + "," + (manual ? "true" : "false") + ");" +
                    "}}catch(e){}})();";
                BeginInvoke((Action)(() =>
                {
                    try { webView.CoreWebView2.ExecuteScriptAsync(script); }
                    catch { }
                }));
            }
            catch { }
        }

        private void StartDesktopHydration()
        {
            if (string.IsNullOrWhiteSpace(lastPayloadRaw))
            {
                SetDesktopStatus("没有可补全的数据，请先收集");
                EnableHydrateButton();
                return;
            }
            Dictionary<string, object> data;
            try
            {
                data = json.Deserialize<Dictionary<string, object>>(lastPayloadRaw);
            }
            catch
            {
                SetDesktopStatus("补全失败：数据解析错误");
                EnableHydrateButton();
                return;
            }
            nhentaiHydrateManual = true;
            QueueNhentaiEnrichment(data, true);
        }


        private static HttpClient CreateZeriHttpClient()
        {
            var client = new HttpClient();
            client.Timeout = TimeSpan.FromSeconds(12);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36");
            return client;
        }

        private static readonly Regex ZeriAnchorRegex = new Regex(
            "href=\"[^\"]*?c_id=([0-9a-f]{6,})[^\"]*?comic_id=(\\d+)[^\"]*\"",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex ZeriTagRegex = new Regex(
            @"""type""\s*:\s*""(artist|group|language|tag|parody|character|other)""[^{}]{0,600}?""name""\s*:\s*""((?:[^""\\]|\\.)*)""",
            RegexOptions.Compiled);

        private static readonly Regex ZeriImageRegex = new Regex(
            @"(?:data-src|data-original|src)=[""']([^""']+\.(?:avif|jpe?g|webp|png))[""']",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex ZeriThumbRegex = new Regex(
            @"/thumbnail/\d+/(\d+)/\d+\.",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex ZeriPagesRegex = new Regex(
            @"Length\s*:\s*</span>\s*(\d+)\s*pages",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static int ToIntValue(object value)
        {
            if (value == null) return 0;
            int parsed;
            return int.TryParse(Convert.ToString(value), out parsed) ? parsed : 0;
        }

        private static long ToLongValue(object value)
        {
            if (value == null) return 0;
            long parsed;
            return long.TryParse(Convert.ToString(value), out parsed) ? parsed : 0;
        }

        private static string ZeriTitleOf(Dictionary<string, object> gallery)
        {
            if (gallery == null) return "";
            object value;
            if (gallery.TryGetValue("japaneseTitle", out value) && !string.IsNullOrWhiteSpace(Convert.ToString(value)))
                return Convert.ToString(value);
            if (gallery.TryGetValue("englishTitle", out value) && !string.IsNullOrWhiteSpace(Convert.ToString(value)))
                return Convert.ToString(value);
            return "";
        }

        private static string ZeriCacheKeyOf(Dictionary<string, object> gallery)
        {
            if (gallery == null) return "";
            object id;
            if (gallery.TryGetValue("id", out id))
            {
                var text = Convert.ToString(id) ?? "";
                if (text.Length > 0) return "id:" + text;
            }
            var cId = ZeriCIdOf(gallery);
            return string.IsNullOrEmpty(cId) ? "" : "c:" + cId;
        }

        private static string ZeriCIdOf(Dictionary<string, object> gallery)
        {
            if (gallery == null) return null;
            object value;
            if (gallery.TryGetValue("cId", out value) && !string.IsNullOrWhiteSpace(Convert.ToString(value)))
                return Convert.ToString(value);
            string url = "";
            if (gallery.TryGetValue("url", out value)) url = Convert.ToString(value) ?? "";
            var match = Regex.Match(url ?? "", @"[?&]c_id=([0-9a-f]{6,})", RegexOptions.IgnoreCase);
            return match.Success ? match.Groups[1].Value : null;
        }

        private static string UnescapeJsonString(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "";
            try
            {
                var serializer = new JavaScriptSerializer();
                return serializer.Deserialize<string>("\"" + raw + "\"");
            }
            catch
            {
                return raw;
            }
        }

        private static string MapZeriLanguage(string name)
        {
            switch ((name ?? "").Trim().ToLowerInvariant())
            {
                case "japanese": return "japanese";
                case "english": return "english";
                case "chinese": return "chinese";
                case "korean": return "korean";
                case "spanish": return "spanish";
                case "french": return "french";
                case "german": return "german";
                case "russian": return "russian";
                case "portuguese": return "portuguese";
                case "italian": return "italian";
                case "vietnamese": return "vietnamese";
                case "thai": return "thai";
                case "indonesian": return "indonesian";
                case "polish": return "polish";
                case "turkish": return "turkish";
                case "dutch": return "dutch";
                case "hungarian": return "hungarian";
                case "czech": return "czech";
                case "ukrainian": return "ukrainian";
                case "arabic": return "arabic";
                // "translated"/"other"/"mixed" are site status/category markers,
                // not languages; returning null keeps them out of the language chips.
                default: return null;
            }
        }

        private async Task<string> ZeriFetchAsync(string url)
        {
            try
            {
                return await zeriHttp.GetStringAsync(url);
            }
            catch (Exception ex)
            {
                LogZeriEnrich("fetch-fail " + ex.GetType().Name + " " + url);
                return null;
            }
        }

        private static IEnumerable<Dictionary<string, object>> ZeriPayloadGalleries(
            Dictionary<string, object> data)
        {
            var keys = new[]
            {
                "translations", "series", "highRelated", "lowRelated",
                "related", "sameAuthor", "titleOnly",
            };
            // lowRelated mirrors sameAuthor for Zeri payloads and nested
            // seriesVariants repeat their representative, so de-duplicate or
            // every enrichment pass processes (and fetches) the same work twice.
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var key in keys)
            {
                object raw;
                if (!data.TryGetValue(key, out raw)) continue;
                var items = raw as System.Collections.IEnumerable;
                if (items == null || raw is string) continue;
                foreach (var item in items)
                {
                    var gallery = item as Dictionary<string, object>;
                    if (gallery == null) continue;
                    object source;
                    gallery.TryGetValue("source", out source);
                    if (!string.Equals(Convert.ToString(source), "zeri", StringComparison.OrdinalIgnoreCase))
                        continue;
                    var galleryKey = ZeriCacheKeyOf(gallery);
                    if (!string.IsNullOrEmpty(galleryKey) && !seen.Add(galleryKey)) continue;
                    yield return gallery;
                    // language variants are nested under seriesVariants
                    object variantsRaw;
                    if (gallery.TryGetValue("seriesVariants", out variantsRaw))
                    {
                        var variants = variantsRaw as System.Collections.IEnumerable;
                        if (variants != null && !(variantsRaw is string))
                        {
                            foreach (var variantItem in variants)
                            {
                                var variant = variantItem as Dictionary<string, object>;
                                if (variant == null) continue;
                                object variantSource;
                                variant.TryGetValue("source", out variantSource);
                                if (!string.Equals(Convert.ToString(variantSource), "zeri", StringComparison.OrdinalIgnoreCase))
                                    continue;
                                var variantKey = ZeriCacheKeyOf(variant);
                                if (!string.IsNullOrEmpty(variantKey) && !seen.Add(variantKey)) continue;
                                yield return variant;
                            }
                        }
                    }
                }
            }
        }

        private bool IsZeriLight(Dictionary<string, object> gallery)
        {
            var pages = ToIntValue(gallery.ContainsKey("pages") ? gallery["pages"] : null);
            var guessed = gallery.ContainsKey("artistGuessed") && Convert.ToBoolean(gallery["artistGuessed"]);
            object rawTags;
            var tagCount = 0;
            if (gallery.TryGetValue("tags", out rawTags))
            {
                var tags = rawTags as System.Collections.IEnumerable;
                if (tags != null && !(rawTags is string))
                {
                    foreach (var unused in tags) tagCount += 1;
                }
            }
            return pages <= 0 || guessed || tagCount <= 2;
        }

        private static List<string> SanitizeZeriLanguageList(object value)
        {
            var result = new List<string>();
            var items = value as System.Collections.IEnumerable;
            if (items == null || value is string) return result;
            foreach (var item in items)
            {
                var mapped = MapZeriLanguage(Convert.ToString(item));
                if (!string.IsNullOrEmpty(mapped) && !result.Contains(mapped)) result.Add(mapped);
            }
            return result;
        }

        private void ApplyZeriMetaCache(Dictionary<string, object> data)
        {
            if (data == null) return;
            LoadZeriMetaCache();
            if (zeriMetaCache.Count == 0) return;
            var applied = 0;
            foreach (var gallery in ZeriPayloadGalleries(data))
            {
                var cacheKey = ZeriCacheKeyOf(gallery);
                if (string.IsNullOrEmpty(cacheKey)) continue;
                Dictionary<string, object> meta;
                if (!zeriMetaCache.TryGetValue(cacheKey, out meta)) continue;
                foreach (var pair in meta)
                {
                    if (string.Equals(pair.Key, "languages", StringComparison.OrdinalIgnoreCase))
                    {
                        // Older cache entries contain the site's "other"/"translated"
                        // markers; drop them instead of re-injecting them into payloads.
                        gallery[pair.Key] = SanitizeZeriLanguageList(pair.Value);
                        continue;
                    }
                    gallery[pair.Key] = pair.Value;
                }
                applied += 1;
            }
            if (applied > 0) LogZeriEnrich("cache-applied=" + applied + "/" + zeriMetaCache.Count);
        }

        private readonly Dictionary<string, string> zeriComicIdMap =
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        // Session memories that stop the enrichment loop from re-doing the same
        // work on every payload: author pages are fetched once, unresolved
        // titles are searched at most twice, and failed detail fetches retried
        // at most twice.
        private readonly HashSet<string> zeriAuthorFetched =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, int> zeriTitleSearchAttempts =
            new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, int> zeriMetaAttempts =
            new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        private volatile bool zeriEnrichRunning;
        private volatile bool zeriFullReclassifyPending;
        private Dictionary<string, object> zeriPendingEnrich;

        private string zeriLastQueuedSeq = "";

        private void QueueZeriEnrichment(Dictionary<string, object> data)
        {
            if (data == null) return;
            var payloadSource = data.ContainsKey("source") ? Convert.ToString(data["source"]) : "";
            if (!string.Equals(payloadSource, "zeri", StringComparison.OrdinalIgnoreCase)) return;
            var payloadSeq = data.ContainsKey("seq") ? Convert.ToString(data["seq"]) : "";
            zeriPendingEnrich = data;
            zeriFullReclassifyPending = true;
            if (zeriEnrichRunning) return;
            zeriEnrichRunning = true;
            Task.Run(async () =>
            {
                var anyChanged = false;
                try
                {
                    while (true)
                    {
                        var next = Interlocked.Exchange(ref zeriPendingEnrich, null);
                        if (next == null) break;
                        if (await EnrichZeriPassAsync(next)) anyChanged = true;
                    }
                }
                catch (Exception ex)
                {
                    LogZeriEnrich("loop-error " + ex.GetType().Name + ": " + ex.Message);
                }
                finally
                {
                    zeriEnrichRunning = false;
                    // Only ask the browser to reclassify when this round actually
                    // learned something; otherwise the payload -> pass ->
                    // reclassify-all cycle never settles (the browser re-posts a
                    // payload for every reclassify-all command).
                    if (zeriFullReclassifyPending && anyChanged)
                    {
                        zeriFullReclassifyPending = false;
                        if (!string.Equals(payloadSeq, zeriLastQueuedSeq, StringComparison.Ordinal))
                        {
                            zeriLastQueuedSeq = payloadSeq;
                            QueueZeriReclassifyAll();
                        }
                    }
                    else if (zeriFullReclassifyPending)
                    {
                        zeriFullReclassifyPending = false;
                    }
                }
            });
        }

        private int AddZeriAnchors(string html)
        {
            var added = 0;
            if (string.IsNullOrEmpty(html)) return 0;
            foreach (Match match in ZeriAnchorRegex.Matches(html))
            {
                var cId = match.Groups[1].Value;
                var comicId = match.Groups[2].Value;
                if (string.IsNullOrEmpty(cId) || string.IsNullOrEmpty(comicId)) continue;
                if (zeriComicIdMap.ContainsKey(cId)) continue;
                zeriComicIdMap[cId] = comicId;
                added += 1;
            }
            return added;
        }

        private static IEnumerable<string> ZeriTitleVariants(string title)
        {
            var full = (title ?? "").Trim();
            if (full.Length >= 2) yield return full;
            var core = Regex.Replace(full, @"\[[^\]]*\]|\([^)]*\)|（[^）]*）", " ");
            core = Regex.Replace(core, @"\s+", " ").Trim();
            if (core.Length >= 2 && core.Length <= 60 && !string.Equals(core, full, StringComparison.Ordinal))
                yield return core;
        }

        private Dictionary<string, object> BuildZeriMetaFromHtml(string html, string articleUrl)
        {
            var meta = new Dictionary<string, object>();
            var pagesMatch = ZeriPagesRegex.Match(html);
            var pages = pagesMatch.Success ? int.Parse(pagesMatch.Groups[1].Value) : 0;
            var artists = new List<string>();
            var tags = new List<Dictionary<string, object>>();
            var languages = new List<string>();
            foreach (Match match in ZeriTagRegex.Matches(html))
            {
                var type = match.Groups[1].Value;
                var name = UnescapeJsonString(match.Groups[2].Value);
                if (string.IsNullOrWhiteSpace(name)) continue;
                if (type == "artist") artists.Add(name);
                else if (type == "language")
                {
                    var mappedLanguage = MapZeriLanguage(name);
                    if (!string.IsNullOrEmpty(mappedLanguage)) languages.Add(mappedLanguage);
                }
                else
                {
                    tags.Add(new Dictionary<string, object>
                    {
                        { "id", 0 },
                        { "type", type },
                        { "name", name },
                        { "slug", "" },
                        { "url", "" },
                    });
                }
            }

            var thumbUrls = new List<string>();
            foreach (Match imageMatch in ZeriImageRegex.Matches(html))
            {
                var candidate = imageMatch.Groups[1].Value;
                if (candidate.IndexOf("thumbnail", StringComparison.OrdinalIgnoreCase) < 0) continue;
                string absolute;
                try { absolute = new Uri(new Uri(articleUrl), candidate).ToString(); }
                catch { absolute = candidate; }
                if (!thumbUrls.Contains(absolute)) thumbUrls.Add(absolute);
            }

            var mediaId = "";
            var pageUrls = new List<string>();
            if (thumbUrls.Count > 0)
            {
                var thumbMatch = ZeriThumbRegex.Match(thumbUrls[0]);
                if (thumbMatch.Success) mediaId = thumbMatch.Groups[1].Value;
                var byPage = new Dictionary<int, string>();
                var firstPageMatch = Regex.Match(thumbUrls[0], @"^(.*/)(\d+)(\.[a-z0-9]+)$", RegexOptions.IgnoreCase);
                foreach (var thumb in thumbUrls)
                {
                    var pageMatch = Regex.Match(thumb, @"^(.*/)(\d+)(\.[a-z0-9]+)$", RegexOptions.IgnoreCase);
                    if (!pageMatch.Success) continue;
                    int pageNumber;
                    if (!int.TryParse(pageMatch.Groups[2].Value, out pageNumber)) continue;
                    byPage[pageNumber] = thumb;
                    if (!firstPageMatch.Success) firstPageMatch = pageMatch;
                }
                if (firstPageMatch.Success && pages > 0)
                {
                    var prefix = firstPageMatch.Groups[1].Value;
                    var suffix = firstPageMatch.Groups[3].Value;
                    for (var page = 1; page <= pages; page++)
                    {
                        if (!byPage.ContainsKey(page)) byPage[page] = prefix + page + suffix;
                    }
                }
                pageUrls = byPage.OrderBy(pair => pair.Key).Select(pair => pair.Value).ToList();
            }

            if (pages > 0) meta["pages"] = pages;
            if (pageUrls.Count > 0) meta["pageUrls"] = pageUrls.ToArray();
            if (mediaId.Length > 0) meta["media_id"] = mediaId;
            var uniqueArtists = new List<string>();
            var seenArtists = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var artist in artists)
            {
                if (string.IsNullOrWhiteSpace(artist)) continue;
                if (!seenArtists.Add(artist.Trim())) continue;
                uniqueArtists.Add(artist.Trim());
            }
            var uniqueLanguages = new List<string>();
            var seenLanguages = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var language in languages)
            {
                if (string.IsNullOrWhiteSpace(language)) continue;
                if (!seenLanguages.Add(language)) continue;
                uniqueLanguages.Add(language);
            }
            var uniqueTags = new List<Dictionary<string, object>>();
            var seenTags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var tag in tags)
            {
                var key = Convert.ToString(tag["type"]) + ":" + Convert.ToString(tag["name"]);
                if (!seenTags.Add(key)) continue;
                uniqueTags.Add(tag);
            }
            if (uniqueArtists.Count > 0)
            {
                meta["artists"] = uniqueArtists.ToArray();
                meta["artistGuessed"] = false;
            }
            if (uniqueTags.Count > 0) meta["tags"] = uniqueTags.ToArray();
            if (uniqueLanguages.Count > 0) meta["languages"] = uniqueLanguages.ToArray();
            meta["hydrated"] = true;
            return meta;
        }

        private void QueueZeriReclassify(List<Dictionary<string, object>> items)
        {
            if (items == null || items.Count == 0) return;
            try
            {
                var compact = new List<Dictionary<string, object>>();
                foreach (var item in items)
                {
                    var copy = new Dictionary<string, object>();
                    foreach (var pair in item)
                    {
                        if (pair.Key == "pageUrls") continue;
                        copy[pair.Key] = pair.Value;
                    }
                    compact.Add(copy);
                }
                var chunks = 0;
                lock (commandLock)
                {
                    for (var offset = 0; offset < compact.Count; offset += 20)
                    {
                        var chunk = compact.Skip(offset).Take(20).ToArray();
                        pendingReclassify.Enqueue(json.Serialize(new Dictionary<string, object>
                        {
                            { "action", "zeri-reclassify" },
                            { "galleries", chunk },
                        }));
                        chunks += 1;
                    }
                }
                LogZeriEnrich("reclassify-command items=" + compact.Count + " chunks=" + chunks);
            }
            catch (Exception ex)
            {
                LogZeriEnrich("reclassify-error " + ex.GetType().Name + ": " + ex.Message);
            }
        }

        private void QueueZeriReclassifyAll()
        {
            try
            {
                lock (commandLock)
                {
                    pendingReclassify.Enqueue(json.Serialize(new Dictionary<string, object>
                    {
                        { "action", "zeri-reclassify-all" },
                    }));
                }
                LogZeriEnrich("reclassify-all-command");
            }
            catch (Exception ex)
            {
                LogZeriEnrich("reclassify-all-error " + ex.GetType().Name + ": " + ex.Message);
            }
        }

        private async Task<bool> EnrichZeriPassAsync(Dictionary<string, object> data)
        {
            var targets = new List<Dictionary<string, object>>();
            foreach (var gallery in ZeriPayloadGalleries(data))
            {
                if (!IsZeriLight(gallery)) continue;
                if ((ZeriTitleOf(gallery) ?? "").Trim().Length < 2) continue;
                targets.Add(gallery);
            }
            LogZeriEnrich("pass targets=" + targets.Count);
            if (targets.Count == 0) return false;
            var resolvedNew = 0;

            // Cheap win: author list pages contain hundreds of c_id + comic_id.
            var authorUrls = new List<string>();
            try
            {
                object currentRaw;
                var current = data.TryGetValue("current", out currentRaw)
                    ? currentRaw as Dictionary<string, object>
                    : null;
                object tagsRaw;
                if (current != null && current.TryGetValue("tags", out tagsRaw))
                {
                    var tagList = tagsRaw as System.Collections.IEnumerable;
                    if (tagList != null && !(tagsRaw is string))
                    {
                        foreach (var item in tagList)
                        {
                            var tag = item as Dictionary<string, object>;
                            if (tag == null) continue;
                            object type, url;
                            tag.TryGetValue("type", out type);
                            tag.TryGetValue("url", out url);
                            if (!string.Equals(Convert.ToString(type), "artist", StringComparison.OrdinalIgnoreCase))
                                continue;
                            var urlText = Convert.ToString(url) ?? "";
                            if (urlText.Length > 0 && !authorUrls.Contains(urlText)) authorUrls.Add(urlText);
                        }
                    }
                }
            }
            catch { }
            foreach (var authorUrl in authorUrls.Where(url => !zeriAuthorFetched.Contains(url)).Take(3))
            {
                zeriAuthorFetched.Add(authorUrl);
                resolvedNew += AddZeriAnchors(await ZeriFetchAsync(authorUrl));
                await Task.Delay(120);
            }
            LogZeriEnrich("pass authorUrls=" + authorUrls.Count + " map=" + zeriComicIdMap.Count);

            // Title lookups for still-unresolved candidates (bounded, and each
            // title is retried at most twice per session so a permanently
            // unresolved work cannot burn a lookup on every pass).
            var searched = 0;
            foreach (var gallery in targets)
            {
                var cId = ZeriCIdOf(gallery);
                if (string.IsNullOrEmpty(cId) || zeriComicIdMap.ContainsKey(cId)) continue;
                int attempts;
                zeriTitleSearchAttempts.TryGetValue(cId, out attempts);
                if (attempts >= 2) continue;
                if (searched >= 40) break;
                zeriTitleSearchAttempts[cId] = attempts + 1;
                foreach (var variant in ZeriTitleVariants(ZeriTitleOf(gallery)).Take(2))
                {
                    var listUrl =
                        "https://zeri-m.monster/index.php?route=comic/list&search_key=" +
                        Uri.EscapeDataString(variant);
                    resolvedNew += AddZeriAnchors(await ZeriFetchAsync(listUrl));
                    if (zeriComicIdMap.ContainsKey(cId)) break;
                    await Task.Delay(90);
                }
                searched += 1;
            }
            LogZeriEnrich("pass searched=" + searched + " map=" + zeriComicIdMap.Count);

            var unresolvedTitles = targets
                .Where(gallery =>
                {
                    var cId = ZeriCIdOf(gallery);
                    return string.IsNullOrEmpty(cId) || !zeriComicIdMap.ContainsKey(cId);
                })
                .Select(ZeriTitleOf)
                .Take(12)
                .ToList();
            LogZeriEnrich("unresolved=" + unresolvedTitles.Count + " sample=" +
                string.Join(" | ", unresolvedTitles.Select(title => (title ?? "").Substring(0, Math.Min(30, (title ?? "").Length)))));
            var queue = targets
                .Where(gallery =>
                {
                    var cId = ZeriCIdOf(gallery);
                    if (string.IsNullOrEmpty(cId) || !zeriComicIdMap.ContainsKey(cId)) return false;
                    var cacheKey = ZeriCacheKeyOf(gallery);
                    if (string.IsNullOrEmpty(cacheKey) || zeriMetaCache.ContainsKey(cacheKey)) return false;
                    int attempts;
                    zeriMetaAttempts.TryGetValue(cacheKey, out attempts);
                    return attempts < 2;
                })
                .Take(140)
                .ToList();
            var changed = 0;
            var rendered = 0;
            var updatedItems = new List<Dictionary<string, object>>();
            for (var offset = 0; offset < queue.Count; offset += 12)
            {
                var chunk = queue.Skip(offset).Take(12).ToList();
                var semaphore = new SemaphoreSlim(4);
                var tasks = chunk.Select(async gallery =>
                {
                    await semaphore.WaitAsync();
                    try
                    {
                        var cId = ZeriCIdOf(gallery);
                        string comicId;
                        if (string.IsNullOrEmpty(cId) || !zeriComicIdMap.TryGetValue(cId, out comicId)) return;
                        var cacheKey = ZeriCacheKeyOf(gallery);
                        lock (zeriMetaAttempts)
                        {
                            int attempts;
                            zeriMetaAttempts.TryGetValue(cacheKey, out attempts);
                            zeriMetaAttempts[cacheKey] = attempts + 1;
                        }
                        var articleUrl =
                            "https://zeri-m.monster/index.php?route=comic/article&c_id=" + cId +
                            "&comic_id=" + comicId;
                        var html = await ZeriFetchAsync(articleUrl);
                        if (string.IsNullOrEmpty(html)) return;
                        var meta = BuildZeriMetaFromHtml(html, articleUrl);
                        LogZeriEnrich("meta id=" + cId + " len=" + html.Length +
                            " pages=" + (meta.ContainsKey("pages") ? Convert.ToString(meta["pages"]) : "0") +
                            " pageUrls=" + (meta.ContainsKey("pageUrls") ? ((object[])meta["pageUrls"]).Length : 0));
                        if (meta.Count <= 1) return;
                        lock (zeriMetaAttempts) { zeriMetaAttempts.Remove(cacheKey); }
                        foreach (var pair in meta) gallery[pair.Key] = pair.Value;
                        var update = new Dictionary<string, object>(meta);
                        object galleryId;
                        update["id"] = gallery.TryGetValue("id", out galleryId) ? galleryId : cId;
                        // Hand the resolved public identity back to the browser so
                        // payload items stop carrying gk_id-only URLs / comicId 0.
                        update["cId"] = cId;
                        int comicIdValue = 0;
                        int.TryParse(comicId, out comicIdValue);
                        update["comicId"] = comicIdValue;
                        update["url"] = articleUrl;
                        update["webUrl"] = articleUrl;
                        update["sourceUrl"] = articleUrl;
                        lock (updatedItems) { updatedItems.Add(update); }
                        lock (zeriMetaCache)
                        {
                            zeriMetaCache[cacheKey] = meta;
                        }
                        Interlocked.Increment(ref changed);
                    }
                    finally
                    {
                        semaphore.Release();
                    }
                }).ToList();
                await Task.WhenAll(tasks);
                if (changed > rendered)
                {
                    rendered = changed;
                    SaveZeriMetaCache();
                    var snapshot = json.Serialize(data);
                    try
                    {
                        BeginInvoke((Action)(() =>
                        {
                            try { webView.CoreWebView2.ExecuteScriptAsync("window.renderData(" + snapshot + ");"); }
                            catch { }
                        }));
                    }
                    catch { }
                    LogZeriEnrich("pass progress changed=" + changed);
                }
            }
            LogZeriEnrich("pass changed=" + changed + " queue=" + queue.Count + " resolved=" + resolvedNew);
            if (updatedItems.Count > 0) QueueZeriReclassify(updatedItems);
            return changed > 0 || resolvedNew > 0 || updatedItems.Count > 0;
        }

        /// <summary>Merge one browser-hydrated gallery into the cached payload
        /// snapshot so last-payload.json and diagnostics reflect it.</summary>
        private void MergeHydratedGalleryIntoSnapshot(string body)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(lastPayloadRaw)) return;
                var message = json.Deserialize<Dictionary<string, object>>(body);
                if (message == null || !message.ContainsKey("gallery")) return;
                var gallery = message["gallery"] as Dictionary<string, object>;
                if (gallery == null) return;
                var id = Convert.ToString(gallery.ContainsKey("id") ? gallery["id"] : "");
                if (string.IsNullOrWhiteSpace(id)) return;
                var snapshot = json.Deserialize<Dictionary<string, object>>(lastPayloadRaw);
                if (snapshot == null) return;
                if (!MergeGalleryDictionary(snapshot, gallery, id)) return;
                lastPayloadRaw = json.Serialize(snapshot);
                try
                {
                    File.WriteAllText(
                        Path.Combine(Path.GetDirectoryName(Application.ExecutablePath) ?? ".", "last-payload.json"),
                        lastPayloadRaw);
                }
                catch { }
            }
            catch { }
        }

        private static bool MergeGalleryDictionary(
            Dictionary<string, object> snapshot,
            Dictionary<string, object> gallery,
            string id)
        {
            var keys = new[]
            {
                "translations", "compilations", "series", "related", "highRelated",
                "lowRelated", "sameAuthor", "titleOnly", "magazineIssues", "authorMagazineIssues",
            };
            var source = Convert.ToString(gallery.ContainsKey("source") ? gallery["source"] : "");
            var merged = false;
            foreach (var key in keys)
            {
                object raw;
                if (!snapshot.TryGetValue(key, out raw) || raw == null) continue;
                var items = raw as System.Collections.IEnumerable;
                if (items == null || raw is string) continue;
                foreach (var item in items)
                {
                    var existing = item as Dictionary<string, object>;
                    if (existing == null) continue;
                    var existingId = Convert.ToString(existing.ContainsKey("id") ? existing["id"] : "");
                    if (existingId != id) continue;
                    var existingSource = Convert.ToString(existing.ContainsKey("source") ? existing["source"] : "");
                    if (!string.IsNullOrWhiteSpace(source) &&
                        !string.IsNullOrWhiteSpace(existingSource) &&
                        !string.Equals(existingSource, source, StringComparison.Ordinal))
                        continue;
                    foreach (var pair in gallery) existing[pair.Key] = pair.Value;
                    merged = true;
                }
            }
            return merged;
        }

        private string WriteDiagnosticsPackage(Dictionary<string, object> payload)
        {
            var stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
            var desktopDir = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if (string.IsNullOrEmpty(desktopDir))
                desktopDir = Path.GetDirectoryName(Application.ExecutablePath) ?? "";
            var path = Path.Combine(desktopDir, "nhd-diagnostics-" + stamp + ".zip");
            var appDir = Path.GetDirectoryName(Application.ExecutablePath) ?? "";
            var meta = new Dictionary<string, object>
            {
                { "time", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") },
                { "os", Environment.OSVersion.ToString() },
                { "exePath", RedactDiagnosticText(Application.ExecutablePath) },
                { "settingsRoot", RedactDiagnosticText(LoadSavedRoot()) },
                { "downloadFormat", pendingFormat },
                { "scriptVersion", payload != null && payload.ContainsKey("scriptVersion") ? Convert.ToString(payload["scriptVersion"]) : "" },
                { "source", payload != null && payload.ContainsKey("source") ? Convert.ToString(payload["source"]) : "" },
                { "currentId", CurrentPayloadId(payload) },
            };

            var payloadJson = json.Serialize(payload ?? new Dictionary<string, object>());
            var settingsJson = "";
            try
            {
                var settingsFile = SettingsPath();
                settingsJson = File.Exists(settingsFile) ? File.ReadAllText(settingsFile) : "{}";
            }
            catch
            {
                settingsJson = "{}";
            }

            var logText = "";
            try
            {
                var logFile = Path.Combine(appDir, "zeri-enrich.log");
                if (File.Exists(logFile))
                {
                    var lines = File.ReadAllLines(logFile);
                    var tail = lines.Skip(Math.Max(0, lines.Length - 400));
                    logText = string.Join(Environment.NewLine, tail);
                }
            }
            catch { }

            using (var archive = ZipFile.Open(path, ZipArchiveMode.Create))
            {
                AddZipText(archive, "meta.json", RedactDiagnosticText(json.Serialize(meta)));
                AddZipText(archive, "payload.json", RedactDiagnosticText(payloadJson));
                AddZipText(archive, "settings.json", RedactDiagnosticText(settingsJson));
                AddZipText(archive, "desktop.log", RedactDiagnosticText(logText));
            }
            return path;
        }

        private static void AddZipText(ZipArchive archive, string name, string text)
        {
            var entry = archive.CreateEntry(name, CompressionLevel.Optimal);
            using (var writer = new StreamWriter(entry.Open(), new UTF8Encoding(false)))
            {
                writer.Write(text ?? "");
            }
        }

        private static string CurrentPayloadId(Dictionary<string, object> payload)
        {
            try
            {
                if (payload == null || !payload.ContainsKey("current")) return "";
                var current = payload["current"] as Dictionary<string, object>;
                if (current == null || !current.ContainsKey("id")) return "";
                return Convert.ToString(current["id"]);
            }
            catch
            {
                return "";
            }
        }

        private static string RedactDiagnosticText(string text)
        {
            if (string.IsNullOrEmpty(text)) return text ?? "";
            try
            {
                var profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                if (!string.IsNullOrEmpty(profile))
                {
                    text = text.Replace(profile, "%USERPROFILE%");
                    var userName = Path.GetFileName(profile);
                    if (!string.IsNullOrEmpty(userName)) text = text.Replace(userName, "%USER%");
                }
                var appDir = Path.GetDirectoryName(Application.ExecutablePath) ?? "";
                if (!string.IsNullOrEmpty(appDir)) text = text.Replace(appDir, "%APPDIR%");
            }
            catch { }
            return text;
        }

        private static void LogZeriEnrich(string message)
        {
            try
            {
                File.AppendAllText(
                    Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "zeri-enrich.log"),
                    DateTime.Now.ToString("HH:mm:ss") + " " + message + "\r\n");
            }
            catch { }
        }

        private string BuildPageHtml()
        {
            try
            {
                var baseDir = Path.GetDirectoryName(Application.ExecutablePath);
                var htmlPath = Path.Combine(baseDir, "ui.html");
                var cssPath = Path.Combine(baseDir, "panel.css");
                var html = File.ReadAllText(htmlPath, Encoding.UTF8);
                if (File.Exists(cssPath))
                    html = html.Replace("/*__PANEL_CSS__*/", File.ReadAllText(cssPath, Encoding.UTF8));
                pageHtml = html;
            }
            catch { }
            return pageHtml;
        }

        private static void WriteHtml(NetworkStream stream, string html)
        {
            var body = Encoding.UTF8.GetBytes(html ?? "");
            var header = "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store, must-revalidate\r\nContent-Length: " + body.Length + "\r\nConnection: close\r\n\r\n";
            var headerBytes = Encoding.ASCII.GetBytes(header);
            stream.Write(headerBytes, 0, headerBytes.Length);
            stream.Write(body, 0, body.Length);
        }

        private static void WriteBinary(NetworkStream stream, byte[] body, string contentType)
        {
            var header = "HTTP/1.1 200 OK\r\nContent-Type: " + contentType + "\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: " + body.Length + "\r\nCache-Control: public, max-age=3600\r\nConnection: close\r\n\r\n";
            var headerBytes = Encoding.ASCII.GetBytes(header);
            stream.Write(headerBytes, 0, headerBytes.Length);
            stream.Write(body, 0, body.Length);
        }

        private void WriteJson(NetworkStream stream, string jsonText, int code = 200)
        {
            var body = Encoding.UTF8.GetBytes(jsonText);
            var header = "HTTP/1.1 " + code + " OK\r\nContent-Type: application/json; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: " + body.Length + "\r\nConnection: close\r\n\r\n";
            var headerBytes = Encoding.ASCII.GetBytes(header);
            stream.Write(headerBytes, 0, headerBytes.Length);
            stream.Write(body, 0, body.Length);
        }

        private static string Escape(string value)
        {
            return (value ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", " ").Replace("\n", " ");
        }

        private void SetProgress(int current, int total, string text)
        {
            if (InvokeRequired)
            {
                BeginInvoke((Action)(() => SetProgress(current, total, text)));
                return;
            }
            try
            {
                var script = "window.setProgress(" + current + "," + total + "," + json.Serialize(text) + ");";
                webView.CoreWebView2.ExecuteScriptAsync(script);
            }
            catch { }
        }

        private static void OpenExternalUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return;
            try
            {
                Process.Start(url);
            }
            catch
            {
                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "explorer.exe",
                        Arguments = "\"" + url + "\"",
                        UseShellExecute = true,
                    });
                }
                catch { }
            }
        }

        private static string SettingsPath()
        {
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GalleryDownloader");
            return Path.Combine(dir, "settings.json");
        }

        private static Dictionary<string, object> ReadSettingsFile()
        {
            try
            {
                var file = SettingsPath();
                if (!File.Exists(file)) return new Dictionary<string, object>();
                var serializer = new JavaScriptSerializer();
                return serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(file))
                    ?? new Dictionary<string, object>();
            }
            catch
            {
                return new Dictionary<string, object>();
            }
        }

        private FolderConfirmDecision AskFolderMerge(string summary)
        {
            try
            {
                if (string.Equals(ReadSettingString("autoAllowFolderMerge"), "true", StringComparison.OrdinalIgnoreCase))
                    return FolderConfirmDecision.Allow;
                if (!IsHandleCreated || InvokeRequired) return FolderConfirmDecision.Allow;
                using (var dialog = new Form())
                {
                    dialog.Text = "目录整理确认";
                    dialog.StartPosition = FormStartPosition.CenterParent;
                    dialog.FormBorderStyle = FormBorderStyle.FixedDialog;
                    dialog.MinimizeBox = false;
                    dialog.MaximizeBox = false;
                    dialog.Width = 540;
                    dialog.Height = 280;
                    dialog.BackColor = Color.FromArgb(24, 20, 30);
                    dialog.ForeColor = Color.White;
                    var label = new Label
                    {
                        Text = summary,
                        Left = 16,
                        Top = 14,
                        Width = 500,
                        Height = 150,
                        AutoSize = false,
                    };
                    var allow = new Button { Text = "允许", Left = 16, Top = 180, Width = 110, DialogResult = DialogResult.Yes };
                    var skip = new Button { Text = "跳过本次（不改旧目录）", Left = 136, Top = 180, Width = 190, DialogResult = DialogResult.No };
                    var always = new Button { Text = "以后都允许", Left = 336, Top = 180, Width = 120, DialogResult = DialogResult.OK };
                    var cancel = new Button { Text = "取消", Left = 466, Top = 180, Width = 50, DialogResult = DialogResult.Cancel };
                    dialog.Controls.AddRange(new Control[] { label, allow, skip, always, cancel });
                    dialog.AcceptButton = allow;
                    dialog.CancelButton = cancel;
                    var result = dialog.ShowDialog(this);
                    if (result == DialogResult.Yes) return FolderConfirmDecision.Allow;
                    if (result == DialogResult.OK)
                    {
                        WriteSettingString("autoAllowFolderMerge", "true");
                        return FolderConfirmDecision.AllowAlways;
                    }
                    return FolderConfirmDecision.Skip;
                }
            }
            catch
            {
                return FolderConfirmDecision.Allow;
            }
        }

        private static string ReadSettingString(string key)
        {
            var data = ReadSettingsFile();
            object value;
            return data.TryGetValue(key, out value) ? Convert.ToString(value) : "";
        }

        private static void WriteSettingString(string key, string value)
        {
            try
            {
                var data = ReadSettingsFile();
                data[key] = value;
                var file = SettingsPath();
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                File.WriteAllText(file, new JavaScriptSerializer().Serialize(data), Encoding.UTF8);
            }
            catch { }
        }

        private static bool IsDirectoryWritable(string dir)
        {
            try
            {
                Directory.CreateDirectory(dir);
                var probe = Path.Combine(dir, ".write-test-" + Guid.NewGuid().ToString("N"));
                File.WriteAllText(probe, "ok");
                File.Delete(probe);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static string ResolveCoverCacheDirectory()
        {
            var configured = ReadSettingString("coverCacheDir");
            if (!string.IsNullOrWhiteSpace(configured) && IsDirectoryWritable(configured))
                return configured;
            var dDir = @"D:\Tools\GalleryDownloader\cover-cache";
            if (Directory.Exists(@"D:\") && IsDirectoryWritable(dDir))
                return dDir;
            return Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "GalleryDownloader",
                "cover-cache"
            );
        }

        private string LoadSavedRoot()
        {
            try
            {
                var file = SettingsPath();
                if (!File.Exists(file)) return "";
                var data = json.Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
                if (data != null && data.ContainsKey("root")) return Convert.ToString(data["root"]);
            }
            catch { }
            return "";
        }

        private void SaveRoot(string root)
        {
            WriteSettingString("root", root);
        }

        private void DownloadDone(string text, bool ok)
        {
            if (InvokeRequired)
            {
                BeginInvoke((Action)(() => DownloadDone(text, ok)));
                return;
            }
            try
            {
                var script = "window.downloadDone(" + json.Serialize(text) + "," + (ok ? "true" : "false") + ");";
                webView.CoreWebView2.ExecuteScriptAsync(script);
            }
            catch { }

            var cancelled = !ok
                && !string.IsNullOrEmpty(text)
                && text.StartsWith("下载已取消", StringComparison.Ordinal);
            if (cancelled)
            {
                int cleared;
                lock (downloadQueueLock)
                {
                    cleared = downloadQueue.Count;
                    downloadQueue.Clear();
                    downloadBusy = false;
                    activeDownload = null;
                }
                if (cleared > 0)
                {
                    try
                    {
                        webView.CoreWebView2.ExecuteScriptAsync(
                            "window.setStatus("
                                + json.Serialize("下载已取消，已清空队列中的 " + cleared + " 个任务。")
                                + ");"
                        );
                    }
                    catch { }
                }
                return;
            }

            bool hasNext;
            lock (downloadQueueLock)
            {
                downloadBusy = false;
                activeDownload = null;
                hasNext = downloadQueue.Count > 0;
            }
            if (hasNext) TryStartNextDownload();
        }

        private void NotifyDownloadQueued(DownloadRequest request, int position)
        {
            try
            {
                var payload = json.Serialize(new
                {
                    title = request.Title,
                    position = Math.Max(1, position),
                    path = request.TargetPath,
                });
                webView.CoreWebView2.ExecuteScriptAsync("window.downloadQueued(" + payload + ");");
            }
            catch { }
        }

        private void NotifyDownloadStarted(DownloadRequest request, int remaining)
        {
            try
            {
                var payload = json.Serialize(new
                {
                    title = request.Title,
                    path = request.TargetPath,
                    format = request.Extension,
                    mode = request.Official ? "official" : "local",
                    remaining = remaining,
                });
                webView.CoreWebView2.ExecuteScriptAsync("window.downloadQueueStart(" + payload + ");");
            }
            catch { }
        }

        private void TryStartNextDownload()
        {
            DownloadRequest next;
            int remaining;
            lock (downloadQueueLock)
            {
                if (downloadBusy) return;
                if (downloadQueue.Count == 0)
                {
                    activeDownload = null;
                    return;
                }
                next = downloadQueue.Dequeue();
                remaining = downloadQueue.Count;
                downloadBusy = true;
                activeDownload = next;
            }
            try
            {
                downloadCancellation = new CancellationTokenSource();
                var token = downloadCancellation.Token;
                SetDownloadMode(next.Official ? "official" : "local");
                NotifyDownloadStarted(next, remaining);
                if (next.Official)
                    Task.Run(() => DownloadOfficialWorker(next.Gallery, next.Root, token));
                else
                    Task.Run(() => DownloadWorker(next.Gallery, next.Root, next.Extension, token, next.Mode));
            }
            catch (Exception ex)
            {
                lock (downloadQueueLock)
                {
                    downloadBusy = false;
                    activeDownload = null;
                }
                DownloadDone("下载启动失败：" + ex.Message, false);
            }
        }

        private static string FirstMissingDirectory(string root, string targetDir)
        {
            var missing = new List<string>();
            var current = targetDir;
            while (!string.IsNullOrWhiteSpace(current) && !Directory.Exists(current))
            {
                missing.Add(current);
                var parent = Path.GetDirectoryName(current);
                if (string.IsNullOrWhiteSpace(parent) || string.Equals(parent, current, StringComparison.OrdinalIgnoreCase))
                    break;
                current = parent;
            }
            if (missing.Count == 0) return null;
            missing.Reverse();
            return missing[0];
        }

        private void PrepareDownload(Gallery gallery, string root, string format)
        {
            if (gallery.pageUrls == null || gallery.pageUrls.Count == 0)
            {
                MessageBox.Show(this, "该作品没有图片列表，请回到浏览器重新收集。", "提示");
                return;
            }
            if (string.IsNullOrWhiteSpace(root))
            {
                MessageBox.Show(this, "请选择下载目录。", "提示");
                return;
            }
            var extension = string.Equals(format, "zip", StringComparison.OrdinalIgnoreCase) ? "zip" : "cbz";
            var target = PlanPath(gallery, root, extension);
            var targetDir = Path.GetDirectoryName(target);
            var warnings = new List<string>();
            if (PathNaming.Notes.Count > 0) warnings.AddRange(PathNaming.Notes);
            var firstMissing = FirstMissingDirectory(root, targetDir);
            if (firstMissing != null)
            {
                var leaf = Path.GetFileName(firstMissing.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
                warnings.Add(string.IsNullOrWhiteSpace(leaf)
                    ? "目标目录不存在，将自动创建。"
                    : "目标目录不存在，将从“" + leaf + "”开始自动创建后续目录。");
            }
            if (File.Exists(target)) warnings.Add("目标文件已存在，继续会覆盖同名文件。");
            CleanupStaleResume(root);
            object dedupeInfo = null;
            try
            {
                var existingWork = FindExistingWork(root, gallery, targetDir);
                if (!string.IsNullOrWhiteSpace(existingWork))
                {
                    var rel = existingWork;
                    if (!string.IsNullOrWhiteSpace(root) && existingWork.StartsWith(root, StringComparison.OrdinalIgnoreCase))
                        rel = existingWork.Substring(root.Length).TrimStart('\\', '/');
                    var samePath = string.Equals(existingWork, target, StringComparison.OrdinalIgnoreCase);
                    warnings.Add(samePath
                        ? "库中已存在该作品（就是当前目标文件），可另存为副本、覆盖或跳过。"
                        : "库中已存在该作品：" + rel + "，可另存为副本或跳过。");
                    dedupeInfo = new { path = existingWork, rel = rel, samePath = samePath };
                }
                else if (File.Exists(target))
                {
                    warnings.Add("目标文件已存在，继续会覆盖同名文件。");
                }
            }
            catch
            {
                dedupeInfo = null;
            }
            var isMagazine = !string.IsNullOrWhiteSpace(MagazineFolder(gallery));
            if (!isMagazine && (gallery.artists ?? new List<string>()).Count > 1)
                warnings.Add("检测到多个作者，作者目录将合并。");
            if (!isMagazine && string.IsNullOrWhiteSpace(gallery.japaneseTitle))
                warnings.Add("日文标题缺失，目录将使用英文标题。");
            pendingGallery = gallery;
            var officialEligible =
                (gallery.source == "nhentai" && !string.IsNullOrWhiteSpace(gallery.accessToken))
                || gallery.source == "hentaizap";
            var requestedOfficial = string.Equals(format, "official", StringComparison.OrdinalIgnoreCase);
            if (requestedOfficial && !officialEligible)
            {
                // Only nhentai's official CBZ depends on the login token; other
                // sources (Zeri/HanimeOne) are local-only and should switch
                // silently instead of warning about an nhentai login.
                if (gallery.source == "nhentai")
                {
                    warnings.Add("未检测到 nhentai 登录态，官方 CBZ 不可用；已切换为本地 ZIP。登录 nhentai 后重试可下载官方 CBZ。");
                }
                format = extension;
            }
            pendingFormat = format;
            var useOfficial = requestedOfficial && officialEligible;
            warnings = warnings.Distinct().ToList();
            var payload = json.Serialize(new
            {
                title = gallery.DisplayTitle,
                sub = gallery.japaneseTitle,
                path = target,
                warnings,
                exists = File.Exists(target),
                mode = useOfficial ? "official" : "local",
                format = useOfficial ? "official" : extension,
                dedupe = dedupeInfo,
            });
            webView.CoreWebView2.ExecuteScriptAsync("window.showDownloadDialog(" + payload + ");");
        }

        private void StartConfirmedDownload(Gallery gallery, string root, string format, string mode = "")
        {
            var extension = string.Equals(format, "zip", StringComparison.OrdinalIgnoreCase) ? "zip" : "cbz";
            var official = string.Equals(format, "official", StringComparison.OrdinalIgnoreCase)
                && ((gallery.source == "nhentai" && !string.IsNullOrWhiteSpace(gallery.accessToken))
                    || gallery.source == "hentaizap");
            if (string.Equals(format, "official", StringComparison.OrdinalIgnoreCase) && !official)
            {
                if (gallery.source == "nhentai")
                {
                    MessageBox.Show(this, "未检测到 nhentai 登录态，官方 CBZ 不可用。\n请登录 nhentai 后重试，或选择本地 ZIP。", "官方 CBZ 不可用");
                    return;
                }
                format = extension;
            }
            string targetPath = "";
            try { targetPath = PlanPath(gallery, root, extension); } catch { }
            var request = new DownloadRequest
            {
                Gallery = gallery,
                Root = root,
                Format = official ? "official" : extension,
                Extension = extension,
                Official = official,
                TargetPath = targetPath,
                Title = gallery.DisplayTitle,
                Mode = mode,
            };

            bool busy;
            int queueLength;
            lock (downloadQueueLock)
            {
                if (downloadQueue.Count >= DownloadQueueMax)
                {
                    busy = false;
                    queueLength = -1;
                }
                else
                {
                    downloadQueue.Enqueue(request);
                    busy = downloadBusy;
                    queueLength = downloadQueue.Count;
                }
            }
            if (queueLength < 0)
            {
                MessageBox.Show(
                    this,
                    "下载队列已满（最多 " + DownloadQueueMax + " 个等待），请等当前任务完成后再试。",
                    "下载队列已满"
                );
                return;
            }
            if (busy) NotifyDownloadQueued(request, queueLength);
            TryStartNextDownload();
        }

        private void SetDownloadDialogProgress(int current, int total, string text)
        {
            if (InvokeRequired)
            {
                BeginInvoke((Action)(() => SetDownloadDialogProgress(current, total, text)));
                return;
            }
            try
            {
                webView.CoreWebView2.ExecuteScriptAsync(
                    "window.setDownloadProgress(" + current + "," + total + "," + json.Serialize(text) + ");"
                );
            }
            catch { }
        }

        private void SetDownloadMode(string mode)
        {
            if (InvokeRequired)
            {
                BeginInvoke((Action)(() => SetDownloadMode(mode)));
                return;
            }
            try
            {
                webView.CoreWebView2.ExecuteScriptAsync(
                    "window.setDownloadMode(" + json.Serialize(mode) + ");"
                );
            }
            catch { }
        }

        private static string BuildComicInfoXml(Gallery gallery)
        {
            var en = CleanTitle(string.IsNullOrWhiteSpace(gallery.englishTitle) ? gallery.japaneseTitle : gallery.englishTitle);
            var jp = CleanTitle(string.IsNullOrWhiteSpace(gallery.japaneseTitle) ? gallery.englishTitle : gallery.japaneseTitle);
            var enSeries = ParseSeries(en);
            var jpSeries = ParseSeries(jp);
            var series = en;
            var title = en;
            var number = "";
            if (enSeries != null)
            {
                series = enSeries.Base;
                title = enSeries.Base;
                number = enSeries.Index.ToString("00");
            }
            else if (jpSeries != null && string.IsNullOrWhiteSpace(en))
            {
                series = jpSeries.Base;
                title = jpSeries.Base;
                number = jpSeries.Index.ToString("00");
            }
            var artists = string.Join(", ", (gallery.artists ?? new List<string>()).Where(a => !string.IsNullOrWhiteSpace(a)));
            var groups = string.Join(", ", GroupFolders(gallery));
            var language = ExtractLanguage(gallery);
            var pageCount = Math.Max(gallery.pages, (gallery.pageUrls ?? new List<string>()).Count);
            var magazine = MagazineFolder(gallery);
            var manga = "Yes";
            var publisher = groups;
            var ageRating = "Adult";
            if (!string.IsNullOrWhiteSpace(magazine))
            {
                var issue = CleanTitle(MagazineFileBase(gallery));
                if (!string.IsNullOrWhiteSpace(issue))
                {
                    series = issue;
                    title = issue;
                    number = issue;
                }
                publisher = magazine;
                manga = "YesAndRightToLeft";
                ageRating = "Adults Only 18+";
                if (string.IsNullOrWhiteSpace(language)) language = "ja";
            }
            var tagNames = string.Join(", ", (gallery.tags ?? new List<Tag>())
                .Where(t => t != null && !string.IsNullOrWhiteSpace(t.name))
                .Select(t => t.name)
                .Take(80));
            var web = gallery.source == "nhentai" && !string.IsNullOrWhiteSpace(gallery.id)
                ? "https://nhentai.net/g/" + gallery.id + "/"
                : "";
            string Esc(string value) => System.Security.SecurityElement.Escape(value ?? "") ?? "";
            return "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
                + "<ComicInfo>\n"
                + "  <Title>" + Esc(title) + "</Title>\n"
                + "  <Series>" + Esc(series) + "</Series>\n"
                + "  <Number>" + Esc(number) + "</Number>\n"
                + "  <Writer>" + Esc(artists) + "</Writer>\n"
                + "  <Publisher>" + Esc(publisher) + "</Publisher>\n"
                + "  <LanguageISO>" + Esc(language) + "</LanguageISO>\n"
                + "  <PageCount>" + pageCount + "</PageCount>\n"
                + "  <Tags>" + Esc(tagNames) + "</Tags>\n"
                + "  <Web>" + Esc(web) + "</Web>\n"
                + "  <Manga>" + manga + "</Manga>\n"
                + "  <AgeRating>" + ageRating + "</AgeRating>\n"
                + "</ComicInfo>\n";
        }

        private static void EnsureComicInfo(string path, Gallery gallery)
        {
            try
            {
                using (var archive = ZipFile.Open(path, ZipArchiveMode.Update))
                {
                    if (archive.Entries.Any(e => string.Equals(e.FullName, "ComicInfo.xml", StringComparison.OrdinalIgnoreCase)))
                        return;
                    var entry = archive.CreateEntry("ComicInfo.xml", CompressionLevel.NoCompression);
                    var bytes = Encoding.UTF8.GetBytes(BuildComicInfoXml(gallery));
                    using (var stream = entry.Open()) stream.Write(bytes, 0, bytes.Length);
                }
            }
            catch
            {
                /* keep the downloaded ZIP even if metadata injection fails */
            }
        }

        private const string ResumeRootDir = ".nhd-resume";

        private void DownloadWorker(Gallery gallery, string root, string extension, CancellationToken token, string mode = "")
        {
            string target = null;
            string cacheRoot = null;
            try
            {
                target = PlanPath(gallery, root, extension);
                if (string.Equals(mode, "copy", StringComparison.OrdinalIgnoreCase) && File.Exists(target))
                    target = UniqueTargetPath(target);
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                var total = gallery.pageUrls.Count > 0
                    ? gallery.pageUrls.Count
                    : Math.Max(gallery.pages, 0);
                if (total <= 0) throw new Exception("没有可下载的页面。");
                var pad = Math.Max(3, total.ToString().Length);

                cacheRoot = Path.Combine(root, ResumeRootDir, $"{gallery.source}-{gallery.id}");
                var pagesDir = Path.Combine(cacheRoot, "pages");
                var taskFile = Path.Combine(cacheRoot, "task.json");
                var signature = target + "|" + total + "|" + extension;
                var existingSignature = ReadResumeSignature(taskFile);
                if (!string.IsNullOrWhiteSpace(existingSignature) && existingSignature != signature)
                    TryDeleteDirectory(pagesDir);
                Directory.CreateDirectory(pagesDir);
                WriteResumeTask(taskFile, signature, gallery, total);

                var cacheMap = new Dictionary<int, string>();
                try
                {
                    foreach (var file in Directory.GetFiles(pagesDir))
                    {
                        var name = Path.GetFileName(file);
                        var dot = name.IndexOf('.');
                        if (dot <= 0) continue;
                        int index;
                        if (int.TryParse(name.Substring(0, dot), out index) && index >= 1 && index <= total)
                            cacheMap[index - 1] = file;
                    }
                }
                catch { }

                SetProgress(cacheMap.Count, total,
                    cacheMap.Count > 0 ? "继续下载（已完成 " + cacheMap.Count + " 页）…" : "准备下载…");
                SetDownloadDialogProgress(cacheMap.Count, total,
                    cacheMap.Count > 0 ? "继续下载（已完成 " + cacheMap.Count + " 页）" : "准备下载…");

                int done = cacheMap.Count;
                int saved = cacheMap.Count;
                var pagesLock = new object();
                var failed = new ConcurrentQueue<int>();
                using (var http = CreateHttpClient())
                using (var semaphore = new SemaphoreSlim(10))
                {
                    Action<int, byte[]> savePage = (index, data) =>
                    {
                        var ext = SniffExtension(data);
                        var name = (index + 1).ToString(new string('0', pad)) + ext;
                        var path = Path.Combine(pagesDir, name);
                        lock (pagesLock)
                        {
                            File.WriteAllBytes(path, data);
                            cacheMap[index] = path;
                            saved++;
                        }
                    };
                    Action<int> failPage = (index) => failed.Enqueue(index);

                    var tasks = new List<Task>();
                    for (int i = 0; i < total; i++)
                    {
                        if (token.IsCancellationRequested) break;
                        if (cacheMap.ContainsKey(i)) continue;
                        int index = i;
                        tasks.Add(Task.Run(async () =>
                        {
                            await semaphore.WaitAsync();
                            try
                            {
                                if (token.IsCancellationRequested) return;
                                var data = await FetchPageAsync(http, gallery, index, token);
                                if (data == null) failPage(index);
                                else savePage(index, data);
                            }
                            catch
                            {
                                failPage(index);
                            }
                            finally
                            {
                                semaphore.Release();
                                int current = Math.Min(total, Interlocked.Increment(ref done));
                                SetProgress(current, total, "下载中 " + current + "/" + total);
                                SetDownloadDialogProgress(current, total, "下载中 " + current + "/" + total);
                            }
                        }));
                    }
                    Task.WaitAll(tasks.ToArray());

                    for (var round = 0; round < 2 && !failed.IsEmpty && !token.IsCancellationRequested; round++)
                    {
                        var retry = failed.ToArray();
                        while (failed.TryDequeue(out _)) { }
                        using (var retryLimiter = new SemaphoreSlim(4))
                        {
                            var retryTasks = new List<Task>();
                            foreach (var index in retry)
                            {
                                int retryIndex = index;
                                if (cacheMap.ContainsKey(retryIndex)) continue;
                                retryTasks.Add(Task.Run(async () =>
                                {
                                    await retryLimiter.WaitAsync();
                                    try
                                    {
                                        if (token.IsCancellationRequested) return;
                                        var data = await FetchPageAsync(http, gallery, retryIndex, token);
                                        if (data == null) failed.Enqueue(retryIndex);
                                        else savePage(retryIndex, data);
                                    }
                                    catch
                                    {
                                        failed.Enqueue(retryIndex);
                                    }
                                    finally
                                    {
                                        retryLimiter.Release();
                                    }
                                }));
                            }
                            Task.WaitAll(retryTasks.ToArray());
                        }
                        Thread.Sleep(400);
                    }
                }

                if (token.IsCancellationRequested)
                {
                    DownloadDone("下载已取消（已保留断点，重试会从已下载的页继续）", false);
                    return;
                }
                var missing = total - saved;
                if (missing > 0 || cacheMap.Count < total)
                {
                    DownloadDone(
                        "下载不完整：缺少 " + Math.Max(missing, total - cacheMap.Count)
                            + " 页；已保留断点缓存，重试会从已下载的页继续。",
                        false
                    );
                    return;
                }

                var part = target + ".part";
                try { if (File.Exists(part)) File.Delete(part); } catch { }
                using (var archive = ZipFile.Open(part, ZipArchiveMode.Create))
                {
                    var comicInfo = Encoding.UTF8.GetBytes(BuildComicInfoXml(gallery));
                    var infoEntry = archive.CreateEntry("ComicInfo.xml", CompressionLevel.NoCompression);
                    using (var infoStream = infoEntry.Open())
                        infoStream.Write(comicInfo, 0, comicInfo.Length);
                    for (int i = 0; i < total; i++)
                    {
                        if (!cacheMap.ContainsKey(i))
                            throw new Exception("断点缓存缺少第 " + (i + 1) + " 页");
                        var file = cacheMap[i];
                        var entry = archive.CreateEntry(Path.GetFileName(file), CompressionLevel.NoCompression);
                        using (var source = File.OpenRead(file))
                        using (var dest = entry.Open())
                            source.CopyTo(dest);
                    }
                }
                if (File.Exists(target)) File.Delete(target);
                File.Move(part, target);
                TryDeleteDirectory(cacheRoot);
                CleanupStaleResume(root);
                DownloadDone("已保存：" + target, true);
            }
            catch (Exception ex)
            {
                var kept = !string.IsNullOrWhiteSpace(cacheRoot) && Directory.Exists(cacheRoot);
                DownloadDone("下载失败：" + ex.Message + (kept ? "（已保留断点缓存，重试可继续）" : ""), false);
            }
        }

        private static string UniqueTargetPath(string path)
        {
            var dir = Path.GetDirectoryName(path);
            var ext = Path.GetExtension(path);
            var baseName = Path.GetFileNameWithoutExtension(path);
            for (var i = 2; i < 1000; i++)
            {
                var candidate = Path.Combine(dir, baseName + " (" + i + ")" + ext);
                if (!File.Exists(candidate)) return candidate;
            }
            return Path.Combine(dir, baseName + " (copy)" + ext);
        }

        private static string ReadResumeSignature(string taskFile)
        {
            try
            {
                if (!File.Exists(taskFile)) return "";
                var text = File.ReadAllText(taskFile);
                var match = Regex.Match(text, "\"signed\"\\s*:\\s*\"([^\"]*)\"");
                if (!match.Success) return "";
                return Encoding.UTF8.GetString(Convert.FromBase64String(match.Groups[1].Value));
            }
            catch { return ""; }
        }

        private void WriteResumeTask(string taskFile, string signature, Gallery gallery, int total)
        {
            try
            {
                var payload = json.Serialize(new
                {
                    version = 1,
                    signed = Convert.ToBase64String(Encoding.UTF8.GetBytes(signature)),
                    source = gallery.source,
                    id = gallery.id,
                    pageCount = total,
                    updatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                });
                Directory.CreateDirectory(Path.GetDirectoryName(taskFile));
                File.WriteAllText(taskFile, payload);
            }
            catch { }
        }

        private void CleanupStaleResume(string root)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(root)) return;
                var resumeRoot = Path.Combine(root, ResumeRootDir);
                if (!Directory.Exists(resumeRoot)) return;
                var cutoff = DateTime.UtcNow.AddDays(-7);
                foreach (var dir in Directory.GetDirectories(resumeRoot))
                {
                    var info = new DirectoryInfo(dir);
                    if (info.LastWriteTimeUtc < cutoff) { TryDeleteDirectory(dir); continue; }
                    // A task folder without any files is a leftover (completed or
                    // aborted before writing pages): remove it.
                    if (!Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories).Any())
                        TryDeleteDirectory(dir);
                }
                if (!Directory.EnumerateFileSystemEntries(resumeRoot).Any())
                    TryDeleteDirectory(resumeRoot);
            }
            catch { }
        }

        private static void TryDeleteDirectory(string dir)
        {
            try
            {
                if (!string.IsNullOrWhiteSpace(dir) && Directory.Exists(dir))
                    Directory.Delete(dir, true);
            }
            catch { }
        }

        private static string WorkKeyForGallery(Gallery gallery)
        {
            return string.Format("{0}:{1}", gallery.source ?? "nhentai", gallery.id ?? "");
        }

        private static string WorkKeyForWeb(string url)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(url)) return "";
                var uri = new Uri(url.Trim());
                var host = uri.Host.ToLowerInvariant();
                Match match;
                if (host.Contains("nhentai"))
                {
                    match = Regex.Match(uri.AbsolutePath, "^/g/(\\d+)");
                    if (match.Success) return "nhentai:" + match.Groups[1].Value;
                }
                if (host.Contains("hanimeone"))
                {
                    match = Regex.Match(uri.AbsolutePath, "^/comic/(\\d+)");
                    if (match.Success) return "hanimeone:" + match.Groups[1].Value;
                }
                if (host.Contains("hentaizap"))
                {
                    match = Regex.Match(uri.AbsolutePath, "^/gallery/(\\d+)");
                    if (match.Success) return "hentaizap:" + match.Groups[1].Value;
                }
                return "";
            }
            catch { return ""; }
        }

        private static bool ComicInfoMatchesWork(string path, Gallery gallery)
        {
            try
            {
                var key = WorkKeyForGallery(gallery);
                if (string.IsNullOrEmpty(key) || key.EndsWith(":")) return false;
                using (var archive = ZipFile.OpenRead(path))
                {
                    var entry = archive.GetEntry("ComicInfo.xml");
                    if (entry == null) return false;
                    string text;
                    using (var reader = new StreamReader(entry.Open()))
                        text = reader.ReadToEnd();
                    var match = Regex.Match(text, "<Web>([^<]+)</Web>");
                    if (!match.Success) return false;
                    return WorkKeyForWeb(match.Groups[1].Value) == key;
                }
            }
            catch { return false; }
        }

        private static string FindExistingWork(string root, Gallery gallery, string targetDir)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(targetDir) || !Directory.Exists(targetDir)) return null;
                var dirs = new List<string> { targetDir };
                var parent = Path.GetDirectoryName(targetDir);
                if (!string.IsNullOrWhiteSpace(parent) && Directory.Exists(parent))
                {
                    var targetName = Path.GetFileName(targetDir.TrimEnd('\\', '/'));
                    foreach (var dir in Directory.GetDirectories(parent))
                    {
                        if (dirs.Count >= 12) break;
                        if (string.Equals(Path.GetFileName(dir), targetName, StringComparison.OrdinalIgnoreCase))
                            continue;
                        dirs.Add(dir);
                    }
                }
                foreach (var dir in dirs)
                {
                    foreach (var file in Directory.GetFiles(dir, "*.*", SearchOption.TopDirectoryOnly))
                    {
                        var ext = Path.GetExtension(file).ToLowerInvariant();
                        if (ext != ".cbz" && ext != ".zip") continue;
                        if (ComicInfoMatchesWork(file, gallery)) return file;
                    }
                }
                return null;
            }
            catch { return null; }
        }

        private static bool IsValidZip(string path, int expectedPages)
        {
            try
            {
                if (!File.Exists(path)) return false;
                using (var fs = File.OpenRead(path))
                {
                    if (fs.Length < 4) return false;
                    var sig = new byte[4];
                    fs.Read(sig, 0, 4);
                    if (sig[0] != (byte)'P' || sig[1] != (byte)'K') return false;
                }
                using (var archive = ZipFile.OpenRead(path))
                {
                    if (archive.Entries.Count == 0) return false;
                    if (expectedPages > 0)
                    {
                        var images = archive.Entries.Count(e => Regex.IsMatch(
                            e.FullName,
                            @"\.(?:jpg|jpeg|png|webp|avif|gif)$",
                            RegexOptions.IgnoreCase
                        ));
                        if (images > 0 && images < expectedPages) return false;
                    }
                }
                return true;
            }
            catch
            {
                return false;
            }
        }

        private bool TryParallelOfficialDownload(
            Gallery gallery,
            string officialUrl,
            string part,
            CancellationToken token
        )
        {
            const int segmentCount = 2;
            var segmentPaths = new List<string>();
            try
            {
                using (var http = CreateHttpClient())
                {
                    http.Timeout = TimeSpan.FromMinutes(5);
                    long total;
                    using (var probeRequest = new HttpRequestMessage(HttpMethod.Get, officialUrl))
                    {
                        probeRequest.Headers.Referrer = new Uri(
                            gallery.source == "hentaizap" ? "https://hentaizap.com/" : "https://nhentai.net/"
                        );
                        probeRequest.Headers.TryAddWithoutValidation("Accept", "application/zip,application/octet-stream,*/*");
                        probeRequest.Headers.Range = new System.Net.Http.Headers.RangeHeaderValue(0, 0);
                        using (var probeResponse = http.SendAsync(
                            probeRequest,
                            HttpCompletionOption.ResponseHeadersRead,
                            token
                        ).GetAwaiter().GetResult())
                        {
                            if ((int)probeResponse.StatusCode != 206
                                || probeResponse.Content.Headers.ContentRange == null
                                || !probeResponse.Content.Headers.ContentRange.Length.HasValue)
                            {
                                return false;
                            }
                            total = probeResponse.Content.Headers.ContentRange.Length.Value;
                        }
                    }
                    if (total <= 0 || total < 8L * 1024 * 1024)
                    {
                        return false;
                    }
                    if (File.Exists(part))
                    {
                        try { File.Delete(part); } catch { }
                    }
                    var segmentSize = total / segmentCount;
                    long completed = 0;
                    var progressLock = new object();
                    var lastReport = DateTime.MinValue;
                    var tasks = new List<Task>();
                    for (var i = 0; i < segmentCount; i++)
                    {
                        int index = i;
                        long start = index * segmentSize;
                        long end = index == segmentCount - 1 ? total - 1 : start + segmentSize - 1;
                        var segmentPath = part + ".seg" + index;
                        segmentPaths.Add(segmentPath);
                        tasks.Add(Task.Run(async () =>
                        {
                            token.ThrowIfCancellationRequested();
                            using (var segmentRequest = new HttpRequestMessage(HttpMethod.Get, officialUrl))
                            {
                                segmentRequest.Headers.Referrer = new Uri(
                                    gallery.source == "hentaizap" ? "https://hentaizap.com/" : "https://nhentai.net/"
                                );
                                segmentRequest.Headers.TryAddWithoutValidation("Accept", "application/zip,application/octet-stream,*/*");
                                segmentRequest.Headers.Range = new System.Net.Http.Headers.RangeHeaderValue(start, end);
                                using (var response = await http.SendAsync(
                                    segmentRequest,
                                    HttpCompletionOption.ResponseHeadersRead,
                                    token
                                ).ConfigureAwait(false))
                                {
                                    if ((int)response.StatusCode != 206)
                                    {
                                        throw new Exception("并行下载端点不支持 Range");
                                    }
                                    using (var input = await response.Content.ReadAsStreamAsync().ConfigureAwait(false))
                                    using (var output = new FileStream(
                                        segmentPath,
                                        FileMode.Create,
                                        FileAccess.Write,
                                        FileShare.None,
                                        262144,
                                        FileOptions.SequentialScan
                                    ))
                                    {
                                        var buffer = new byte[262144];
                                        int read;
                                        while ((read = await input.ReadAsync(buffer, 0, buffer.Length, token).ConfigureAwait(false)) > 0)
                                        {
                                            await output.WriteAsync(buffer, 0, read, token).ConfigureAwait(false);
                                            var current = Interlocked.Add(ref completed, read);
                                            var now = DateTime.UtcNow;
                                            if ((now - lastReport).TotalMilliseconds >= 250 || current >= total)
                                            {
                                                lock (progressLock)
                                                {
                                                    if ((now - lastReport).TotalMilliseconds < 250 && current < total)
                                                    {
                                                        continue;
                                                    }
                                                    lastReport = now;
                                                }
                                                int pct = (int)Math.Min(100, current * 100 / total);
                                                SetDownloadDialogProgress(
                                                    pct,
                                                    100,
                                                    "官方 CBZ 并行下载中 " + pct + "%"
                                                );
                                                SetProgress(pct, 100, "官方 CBZ 并行下载中 " + pct + "%");
                                            }
                                        }
                                    }
                                }
                            }
                        }));
                    }
                    Task.WaitAll(tasks.ToArray());
                    using (var merged = new FileStream(
                        part,
                        FileMode.Create,
                        FileAccess.Write,
                        FileShare.None,
                        262144,
                        FileOptions.SequentialScan
                    ))
                    {
                        foreach (var segmentPath in segmentPaths)
                        {
                            using (var segment = File.OpenRead(segmentPath))
                            {
                                segment.CopyTo(merged);
                            }
                        }
                    }
                    return true;
                }
            }
            catch
            {
                return false;
            }
            finally
            {
                foreach (var segmentPath in segmentPaths)
                {
                    try { if (File.Exists(segmentPath)) File.Delete(segmentPath); } catch { }
                }
            }
        }

        private void DownloadOfficialWorker(Gallery gallery, string root, CancellationToken token)
        {
            try
            {
                var target = PlanPath(gallery, root, "cbz");
                var part = target + ".part";
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                if (File.Exists(target)) File.Delete(target);
                long existingBytes = File.Exists(part) ? new FileInfo(part).Length : 0;
                SetDownloadDialogProgress(0, 1, "正在申请官方 CBZ 地址…");
                var officialUrl = gallery.officialUrl;
                if (string.IsNullOrWhiteSpace(officialUrl))
                {
                    SetDownloadDialogProgress(0, 1, "正在通过浏览器登录态申请官方 CBZ 地址…");
                    officialUrl = RequestOfficialViaBrowser(gallery, token);
                }
                if (!string.IsNullOrWhiteSpace(officialUrl)
                    && officialUrl.StartsWith("ERROR:", StringComparison.Ordinal))
                {
                    throw new Exception(officialUrl.Substring(6));
                }
                if (string.IsNullOrWhiteSpace(officialUrl))
                    throw new Exception("没有拿到官方 CBZ 地址，请重试或改用本地下载");
                var usedParallel = false;
                if (existingBytes == 0 && gallery.source == "hentaizap")
                {
                    SetDownloadDialogProgress(0, 1, "正在探测官方 CBZ 并行分段…");
                    usedParallel = TryParallelOfficialDownload(gallery, officialUrl, part, token);
                }
                if (!usedParallel)
                {
                SetDownloadDialogProgress(
                    existingBytes > 0 ? 1 : 0,
                    1,
                    existingBytes > 0 ? "正在续传官方 CBZ…" : "正在下载官方 CBZ…"
                );
                using (var http = CreateHttpClient())
                {
                    http.Timeout = TimeSpan.FromMinutes(5);
                    using (var request = new HttpRequestMessage(HttpMethod.Get, officialUrl))
                    {
                        request.Headers.Referrer = new Uri(
                            gallery.source == "hentaizap" ? "https://hentaizap.com/" : "https://nhentai.net/"
                        );
                        request.Headers.TryAddWithoutValidation("Accept", "application/zip,application/octet-stream,*/*");
                        if (existingBytes > 0)
                        {
                            request.Headers.Range = new System.Net.Http.Headers.RangeHeaderValue(existingBytes, null);
                        }
                        using (var response = http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token).GetAwaiter().GetResult())
                        {
                            var statusCode = (int)response.StatusCode;
                            if (statusCode == 416 && existingBytes > 0)
                            {
                                throw new Exception("官方 CBZ 续传位置无效，可删除 .part 后重试");
                            }
                            if (!response.IsSuccessStatusCode)
                            {
                                throw new Exception("官方 CBZ 下载失败：HTTP " + statusCode);
                            }
                            bool resumed = statusCode == 206 && existingBytes > 0;
                            if (!resumed && existingBytes > 0)
                            {
                                existingBytes = 0;
                                try { if (File.Exists(part)) File.Delete(part); } catch { }
                            }
                            long total = 0;
                            if (response.Content.Headers.ContentRange != null
                                && response.Content.Headers.ContentRange.Length.HasValue)
                            {
                                total = response.Content.Headers.ContentRange.Length.Value;
                            }
                            else if (response.Content.Headers.ContentLength.HasValue)
                            {
                                total = existingBytes + response.Content.Headers.ContentLength.Value;
                            }
                            using (var input = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                            using (var output = new FileStream(
                                part,
                                resumed ? FileMode.Append : FileMode.Create,
                                FileAccess.Write,
                                FileShare.None,
                                262144,
                                FileOptions.SequentialScan
                            ))
                            {
                                var buffer = new byte[262144];
                                long downloaded = existingBytes;
                                int read;
                                var lastReport = DateTime.MinValue;
                                int lastPct = -1;
                                while (true)
                                {
                                    if (token.IsCancellationRequested) throw new OperationCanceledException();
                                    using (var readCts = CancellationTokenSource.CreateLinkedTokenSource(token))
                                    {
                                        readCts.CancelAfter(TimeSpan.FromSeconds(60));
                                        try
                                        {
                                            read = input.ReadAsync(buffer, 0, buffer.Length, readCts.Token).GetAwaiter().GetResult();
                                        }
                                        catch (OperationCanceledException)
                                        {
                                            if (token.IsCancellationRequested) throw;
                                            throw new Exception("官方 CBZ 读取超时");
                                        }
                                    }
                                    if (read <= 0) break;
                                    output.Write(buffer, 0, read);
                                    downloaded += read;
                                    var now = DateTime.UtcNow;
                                    if (total > 0)
                                    {
                                        int pct = (int)Math.Min(100, downloaded * 100 / total);
                                        if (pct != lastPct
                                            && (pct >= 100
                                                || (now - lastReport).TotalMilliseconds >= 250))
                                        {
                                            lastPct = pct;
                                            lastReport = now;
                                            SetDownloadDialogProgress(pct, 100, "官方 CBZ 下载中 " + pct + "%");
                                            SetProgress(pct, 100, "官方 CBZ 下载中 " + pct + "%");
                                        }
                                    }
                                    else if ((now - lastReport).TotalMilliseconds >= 250)
                                    {
                                        lastReport = now;
                                        string sizeText = (downloaded / 1048576.0).ToString("0.0") + " MB";
                                        SetDownloadDialogProgress(0, 1, "官方 CBZ 下载中，已下载 " + sizeText);
                                    }
                                }
                            }
                        }
                    }
                }
                }
                if (!IsValidZip(part, gallery.pages))
                {
                    try { if (File.Exists(part)) File.Delete(part); } catch { }
                    throw new Exception("官方 CBZ 校验失败（文件不完整或返回了错误页）");
                }
                if (File.Exists(target)) File.Delete(target);
                File.Move(part, target);
                EnsureComicInfo(target, gallery);
                CleanupStaleResume(root);
                DownloadDone("已保存官方 CBZ：" + target, true);
            }
            catch (OperationCanceledException)
            {
                SetDownloadDialogProgress(0, 1, "下载已取消，已保留部分文件");
                DownloadDone("下载已取消，官方 CBZ 已保留 .part 文件，重试可续传", false);
            }
            catch (Exception ex)
            {
                SetDownloadDialogProgress(0, 1, "官方 CBZ 失败，未自动回退本地");
                DownloadDone(
                    "官方下载失败：" + ex.Message + "；已保留 .part 文件，重试可续传",
                    false
                );
            }
        }

        private string RequestOfficialViaBrowser(Gallery gallery, CancellationToken token)
        {
            var requestId = Guid.NewGuid().ToString("N");
            try
            {
                lock (commandLock)
                {
                    pendingCommand = json.Serialize(new
                    {
                        action = "official-gm",
                        galleryId = gallery.id,
                        accessToken = gallery.accessToken,
                        source = gallery.source,
                        requestId,
                    });
                }
            }
            catch
            {
                return "";
            }
            var deadline = DateTime.UtcNow.AddSeconds(gallery.source == "hentaizap" ? 90 : 8);
            while (DateTime.UtcNow < deadline)
            {
                token.ThrowIfCancellationRequested();
                lock (officialLock)
                {
                    string value;
                    if (officialResults.TryGetValue(requestId, out value))
                    {
                        officialResults.Remove(requestId);
                        return value;
                    }
                }
                Thread.Sleep(300);
            }
            return "";
        }

        
        private static HttpClient CreateHttpClient()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;
            var handler = new HttpClientHandler { AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate };
            var client = new HttpClient(handler);
            client.Timeout = TimeSpan.FromSeconds(30);
            client.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/157.0 Safari/537.36");
            return client;
        }

        private static string SniffExtension(byte[] data)
        {
            if (data == null || data.Length < 12) return ".jpg";
            if (data[0] == 0xFF && data[1] == 0xD8) return ".jpg";
            if (data[0] == 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47) return ".png";
            if (data[0] == 0x47 && data[1] == 0x49 && data[2] == 0x46) return ".gif";
            if (Encoding.ASCII.GetString(data, 0, 4) == "RIFF" && Encoding.ASCII.GetString(data, 8, 4) == "WEBP") return ".webp";
            if (Encoding.ASCII.GetString(data, 4, 4) == "ftyp") return ".avif";
            return ".jpg";
        }

        private static async Task<byte[]> FetchPageAsync(HttpClient http, Gallery gallery, int index, CancellationToken token)
        {
            var candidates = new List<string> { gallery.pageUrls[index] };
            var url = gallery.pageUrls[index];
            if (url.Contains("imghentai"))
            {
                var uri = new Uri(url);
                var hostParts = uri.Host.Split('.');
                if (hostParts.Length > 1)
                {
                    var suffix = string.Join(".", hostParts.Skip(1));
                    foreach (var host in new[] { "a1-1", "a1-2", "a2-1", "a3-1", "a3-2", "a3-3" })
                    {
                        var builder = new UriBuilder(uri) { Host = host + "." + suffix };
                        candidates.Add(builder.Uri.AbsoluteUri);
                    }
                }
            }
            if ((gallery.source == "hanimeone" || gallery.source == "nhentai") && !string.IsNullOrEmpty(gallery.media_id))
            {
                foreach (var ext in new[] { "webp", "jpg", "png", "gif" })
                    candidates.Add("https://i.nhentai.net/galleries/" + gallery.media_id + "/" + (index + 1) + "." + ext);
            }
            foreach (var candidate in candidates.Distinct())
            {
                try
                {
                    using (var request = new HttpRequestMessage(HttpMethod.Get, candidate))
                    {
                        if (!string.IsNullOrWhiteSpace(gallery.url))
                            request.Headers.Referrer = new Uri(gallery.url);
                        using (var response = await http.SendAsync(request, token))
                        {
                            if (!response.IsSuccessStatusCode) continue;
                            var data = await response.Content.ReadAsByteArrayAsync();
                            if (data.Length > 0) return data;
                        }
                    }
                }
                catch { }
            }
            return null;
        }

        private static string Sanitize(string value, int max = 120)
        {
            if (string.IsNullOrWhiteSpace(value)) return "Unknown";
            var invalid = Path.GetInvalidFileNameChars();
            var builder = new StringBuilder();
            foreach (var ch in value)
                builder.Append(invalid.Contains(ch) ? '_' : ch);
            var result = builder.ToString().Trim().TrimEnd('.');
            if (result.Length == 0) result = "Unknown";
            if (result.Length > max) result = result.Substring(0, max);
            return result;
        }

        private static string SanitizeFileName(string value, string extension)
        {
            var raw = Sanitize(value, 240) + "." + extension;
            return ShortenFileName(raw, 120);
        }

        
        private static string SlugifyGroup(string value)
        {
            var text = (value ?? "").Trim().ToLowerInvariant();
            text = Regex.Replace(text, @"\s*[|｜]\s*", "-");
            text = Regex.Replace(text, @"[^\p{L}\p{N}]+", "-").Trim('-');
            return text.Length > 80 ? text.Substring(0, 80) : text;
        }

        private static List<string> GroupFolders(Gallery gallery)
        {
            var names = new List<string>();
            foreach (var tag in gallery.tags ?? new List<Tag>())
            {
                if (tag == null || tag.type != "group") continue;
                var slug = (tag.slug ?? "").Trim().ToLowerInvariant();
                if (string.IsNullOrWhiteSpace(slug)) slug = SlugifyGroup(tag.name);
                if (!string.IsNullOrWhiteSpace(slug) && !names.Contains(slug))
                    names.Add(slug);
            }
            return names;
        }

        private static string MagazineFolder(Gallery gallery)
        {
            var title = ((gallery.englishTitle ?? "") + " " + (gallery.japaneseTitle ?? "")).Trim();
            if (!Regex.IsMatch(title, @"^COMIC\s+", RegexOptions.IgnoreCase)) return "";
            var hasDateOrVolume = Regex.IsMatch(
                title,
                @"(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}|\bvol\.?\s*\d+",
                RegexOptions.IgnoreCase
            );
            var known = new[]
            {
                new[] { @"COMIC\s+Kairakuten", "Kairakuten" },
                new[] { @"COMIC\s+HOTMILK", "HOTMILK" },
                new[] { @"COMIC\s+Grape", "Grape" },
                new[] { @"COMIC\s+X-EROS", "X-EROS" },
                new[] { @"COMIC\s+Anthurium", "Anthurium" },
                new[] { @"COMIC\s+ExE", "ExE" },
                new[] { @"COMIC\s+BAVEL", "BAVEL" },
                new[] { @"COMIC\s+SIGMA", "SIGMA" },
                new[] { @"COMIC\s+Shingeki", "Shingeki" },
                new[] { @"COMIC\s+Shitsurakuten", "Shitsurakuten" },
                new[] { @"COMIC\s+(?:KAIEN|快艶)", "KAIEN" },
                new[] { @"WEEKLY\s*快楽天", "WEEKLY Kairakuten" },
                new[] { @"COMIC\s+AUN", "AUN" },
            };
            foreach (var entry in known)
            {
                if (!Regex.IsMatch(title, entry[0], RegexOptions.IgnoreCase)) continue;
                if (hasDateOrVolume) return entry[1];
                // Some magazines only print an issue number ("COMIC ExE 76").
                // Whole issues are large anthologies, so keep a page-count guard.
                if (gallery.pages >= 300 &&
                    Regex.IsMatch(title, @"\s\d{1,3}(?=\s*(?:\[|\(|（|$))"))
                {
                    return entry[1];
                }
                return "";
            }
            if (!hasDateOrVolume) return "";
            var match = Regex.Match(
                title,
                @"^(COMIC\s+[^\(\[\]]+?)(?=\s+(?:vol\.?\s*\d+|(?:19|20)\d{2}[-年]))",
                RegexOptions.IgnoreCase
            );
            return match.Success
                ? Regex.Replace(match.Groups[1].Value.Trim(), @"^COMIC\s+", "", RegexOptions.IgnoreCase)
                : "";
        }

        private static string MagazineFileBase(Gallery gallery)
        {
            var title = ((gallery.englishTitle ?? "") + " " + (gallery.japaneseTitle ?? "")).Trim();
            var english = gallery.englishTitle ?? "";
            var issue = "";
            var yearMonth = Regex.Match(title, @"((?:19|20)\d{2})\s*[-/年.]\s*(\d{1,2})");
            if (yearMonth.Success)
            {
                int month = 0;
                int.TryParse(yearMonth.Groups[2].Value, out month);
                issue = yearMonth.Groups[1].Value + "-" + month.ToString("00");
            }
            else
            {
                var volume = Regex.Match(title, @"vol(?:ume)?\.?\s*(\d{1,3})", RegexOptions.IgnoreCase);
                if (!volume.Success)
                    volume = Regex.Match(title, @"第?\s*(\d{1,3})\s*巻");
                if (!volume.Success)
                    volume = Regex.Match(title, @"#\s*(\d{1,3})");
                var issueNumber = Regex.Match(
                    title,
                    @"(?:^|[\s_])no\.?\s*(\d{1,3})",
                    RegexOptions.IgnoreCase
                );
                if (volume.Success)
                {
                    issue = "Vol." + volume.Groups[1].Value;
                }
                else if (issueNumber.Success)
                {
                    var year = Regex.Match(title, @"((?:19|20)\d{2})");
                    int number = 0;
                    int.TryParse(issueNumber.Groups[1].Value, out number);
                    issue = (year.Success ? year.Groups[1].Value + " " : "")
                        + "No." + number.ToString("00");
                }
                else
                {
                    var bare = Regex.Match(title, @"(?:^|[\s_])(\d{1,3})(?=[\s_\[]|$)");
                    if (bare.Success) issue = "Vol." + bare.Groups[1].Value;
                }
            }
            if (string.IsNullOrWhiteSpace(issue))
                return english;

            var tags = new List<string>();
            var languageMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { "chinese", "Chinese" },
                { "english", "English" },
                { "korean", "Korean" },
                { "spanish", "Spanish" },
                { "french", "French" },
                { "german", "German" },
                { "russian", "Russian" },
                { "portuguese", "Portuguese" },
                { "italian", "Italian" },
            };
            string language = null;
            foreach (var lang in gallery.languages ?? new List<string>())
            {
                string mapped;
                if (!string.IsNullOrWhiteSpace(lang) && languageMap.TryGetValue(lang, out mapped))
                {
                    language = mapped;
                    break;
                }
            }
            var bracketLanguage = Regex.Match(
                title,
                @"\[(Chinese|English|Korean|Spanish|French|German|Russian)\]",
                RegexOptions.IgnoreCase
            );
            if (!string.IsNullOrWhiteSpace(language))
                tags.Add("[" + language + "]");
            else if (bracketLanguage.Success)
                tags.Add("[" + bracketLanguage.Groups[1].Value + "]");
            if (Regex.IsMatch(title, @"decensored|uncensored|無修正", RegexOptions.IgnoreCase))
                tags.Add("[Uncensored]");

            var prefix = Regex.IsMatch(
                title,
                @"(?:^|[\s_])BEAST(?:[\s_\[]|$)",
                RegexOptions.IgnoreCase
            )
                ? "BEAST "
                : "";
            return prefix + issue + (tags.Count > 0 ? " " + string.Join(" ", tags) : "");
        }

        private sealed class SeriesInfo
        {
            public string Base;
            public int Index;
        }

        private static SeriesInfo ParseSeries(string title)
        {
            var text = (title ?? "").Trim();
            if (text.Length == 0) return null;
            Match match = Regex.Match(
                text,
                @"^(.*?)(?:\s*[-–—:]\s*)?(?:ch(?:apter)?|vol(?:ume)?|part|ep(?:isode)?|#)\.?\s*[\(\[]?\s*(\d{1,4})(?:\.\d+)?\s*[\)\]]?\s*$",
                RegexOptions.IgnoreCase
            );
            if (!match.Success)
                match = Regex.Match(text, @"^(.*?)[\s\-–—:]+\s*[\(\[]?\s*(\d{1,2})(?:\.\d+)?\s*[\)\]]?\s*$");
            if (!match.Success)
                match = Regex.Match(text, @"^(.*?)\s*[\(\[]\s*(\d{1,3})(?:\.\d+)?\s*[\)\]]\s*$");
            if (!match.Success)
                match = Regex.Match(text, @"^(.*?)[\s　]*(?:第\s*)?(\d{1,4})\s*[話话章巻卷]\s*$");
            if (!match.Success)
                match = Regex.Match(
                    text,
                    @"^(.*[\p{IsHiragana}\p{IsKatakana}\p{IsCJKUnifiedIdeographs}])[\s　!！?？。、,，.…・:：~〜\-–—]*(\d{1,3})$"
                );
            if (!match.Success) return null;
            var baseText = Regex.Replace(
                match.Groups[1].Value,
                @"[\s\-–—:：!！?？。、,，.…・~〜\(\[\{（【「『""“]+$",
                ""
            ).Trim();
            int index;
            if (!int.TryParse(match.Groups[2].Value, out index)) return null;
            if (baseText.Length < 3 || index < 0 || index > 999) return null;
            return new SeriesInfo { Base = baseText, Index = index };
        }

        private static string CleanTitle(string value)
        {
            var text = (value ?? "").Trim();
            if (text.Length == 0) return "";
            text = Regex.Replace(text, @"^(?:\s*(?:\[[^\]]{1,80}\]|\([^)]{1,80}\))\s*){1,2}", "");
            text = Regex.Split(text, @"\s*[|｜]\s*")[0];
            text = Regex.Replace(
                text,
                @"\s*\((?:C\d{2,3}|COMIC[^)]{0,60}|コミック[^)]{0,60}|WEEKLY[^)]{0,50}|[^)]*\d{4}年\d{1,2}月号)\)",
                "",
                RegexOptions.IgnoreCase
            );
            text = Regex.Replace(text, @"(?:\s*\[[^\]]{1,80}\])+\s*$", "");
            text = Regex.Replace(text, @"\s+[-–—]\s+.*$", "");
            text = Regex.Replace(text, @"\s+", " ").Trim();
            text = text.Trim(' ', '-', '–', '—', ':', '.', ',');
            return text;
        }

        private static string ExtractLanguage(Gallery gallery)
        {
            var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { "chinese", "Chinese" }, { "english", "English" }, { "japanese", "Japanese" },
                { "korean", "Korean" }, { "spanish", "Spanish" }, { "french", "French" },
                { "german", "German" }, { "russian", "Russian" }, { "portuguese", "Portuguese" },
                { "italian", "Italian" },
            };
            foreach (var lang in gallery.languages ?? new List<string>())
            {
                string mapped;
                if (!string.IsNullOrWhiteSpace(lang) && map.TryGetValue(lang, out mapped))
                    return mapped;
            }
            var title = (gallery.englishTitle ?? "") + " " + (gallery.japaneseTitle ?? "");
            var match = Regex.Match(title, @"\[(Chinese|English|Japanese|Korean|Spanish|French|German|Russian|Portuguese|Italian)\]", RegexOptions.IgnoreCase);
            return match.Success ? char.ToUpperInvariant(match.Groups[1].Value[0]) + match.Groups[1].Value.Substring(1).ToLowerInvariant() : "";
        }

        private static void ExtractCreditPair(string title, out string group, out string artist)
        {
            group = "";
            artist = "";
            var match = Regex.Match(
                title ?? "",
                @"\[([^\[\]]{1,80}?)\s*[\(（]([^\)）]{1,80}?)[\)）]\]"
            );
            if (match.Success)
            {
                group = match.Groups[1].Value.Trim();
                artist = match.Groups[2].Value.Trim();
            }
        }

        private static string BilingualFolder(string english, string japanese)
        {
            var en = CleanTitle(english);
            var jp = CleanTitle(japanese);
            if (string.IsNullOrWhiteSpace(en)) en = jp;
            if (string.IsNullOrWhiteSpace(jp) || string.Equals(en, jp, StringComparison.OrdinalIgnoreCase))
                return Sanitize(en);
            return Sanitize(en + "（" + jp + "）", 240);
        }

        private static string FileBase(Gallery gallery, string english, string japanese)
        {
            var value = CleanTitle(english);
            if (string.IsNullOrWhiteSpace(value)) value = CleanTitle(japanese);
            if (string.IsNullOrWhiteSpace(value)) value = "gallery-" + (gallery.id ?? "");
            var tags = new List<string>();
            var language = ExtractLanguage(gallery);
            if (!string.IsNullOrWhiteSpace(language)) tags.Add("[" + language + "]");
            if (gallery.uncensored || Regex.IsMatch((gallery.englishTitle ?? "") + " " + (gallery.japaneseTitle ?? ""), @"uncensored|decensored|無修正", RegexOptions.IgnoreCase))
                tags.Add("[Uncensored]");
            return (value + (tags.Count > 0 ? " " + string.Join(" ", tags) : "")).Trim();
        }

        private static string LeadingJapaneseBracket(string title)
        {
            var match = Regex.Match(title ?? "", @"^\s*\[([^\[\]]{1,80})\]\s*");
            if (!match.Success) return "";
            var name = match.Groups[1].Value.Trim();
            if (!Regex.IsMatch(name, @"[\u3040-\u30ff\u3400-\u9fff]")) return "";
            if (Regex.IsMatch(name, @"^(?:Chinese|English|Japanese|中国翻訳|中国翻译|漢化|汉化|英訳|英译|DL版|Digital|無修正|无修正)$", RegexOptions.IgnoreCase))
                return "";
            return name;
        }

        private static string ArtistFolderName(Gallery gallery, string englishTitle, string japaneseTitle)
        {
            var artists = (gallery.artists ?? new List<string>())
                .Where(a => !string.IsNullOrWhiteSpace(a))
                .ToList();
            var artist = Sanitize(string.Join(" & ", artists).ToLowerInvariant());
            if (artists.Count != 1) return artist;
            string groupEn, artistJp;
            ExtractCreditPair(japaneseTitle, out groupEn, out artistJp);
            if (string.IsNullOrWhiteSpace(artistJp) && GroupFolders(gallery).Count == 0)
                artistJp = LeadingJapaneseBracket(japaneseTitle);
            if (!string.IsNullOrWhiteSpace(artistJp) &&
                !string.Equals(artists[0], artistJp, StringComparison.OrdinalIgnoreCase))
                return Sanitize(artists[0].ToLowerInvariant() + "（" + artistJp + "）");
            return artist;
        }

        private static string GroupFolderName(Gallery gallery, string japaneseTitle)
        {
            var groups = GroupFolders(gallery);
            if (groups.Count == 0) return "";
            var group = groups.Count == 1 ? groups[0] : string.Join(" & ", groups);
            if (groups.Count != 1) return Sanitize(group);
            string groupJp, artistJp;
            ExtractCreditPair(japaneseTitle, out groupJp, out artistJp);
            if (!string.IsNullOrWhiteSpace(groupJp) &&
                !string.Equals(groups[0], groupJp, StringComparison.OrdinalIgnoreCase))
                return Sanitize(groups[0] + "（" + groupJp + "）");
            return Sanitize(group);
        }

        private static string ShortHash(string value)
        {
            uint hash = 2166136261;
            foreach (var ch in value ?? "")
            {
                hash ^= ch;
                hash *= 16777619;
            }
            return hash.ToString("x8").Substring(0, 5);
        }

        private static int LastPunctuationBoundary(string text, int limit)
        {
            const string boundaries = " -–—:：、。！？，,.；;·)]}】》」』/";
            var start = Math.Max(3, limit / 5);
            for (var i = limit - 1; i >= start; i--)
            {
                if (i < text.Length && boundaries.IndexOf(text[i]) >= 0)
                    return i + 1;
            }
            return -1;
        }

        private static string SmartCut(string text, int max)
        {
            var value = (text ?? "").Trim();
            if (max <= 0) return "";
            if (value.Length <= max) return value;
            var boundary = LastPunctuationBoundary(value, max);
            var cut = boundary > 0 ? boundary : max;
            return value.Substring(0, Math.Min(cut, value.Length))
                .TrimEnd(' ', '-', '–', '—', ':', '：', '、', '。', '，', ',', '.', '；', ';', '·', '/');
        }

        private static List<string> SplitClauses(string text)
        {
            var parts = new List<string>();
            foreach (Match match in Regex.Matches(
                text ?? "",
                @"[^,，.。!！?？;；、:：]+[,，.。!！?？;；、:：]?"
            ))
            {
                var value = match.Value.Trim();
                if (value.Length > 0) parts.Add(value);
            }
            return parts;
        }

        private static string TruncateWithHash(string value, int max)
        {
            var text = (value ?? "").Trim();
            if (max <= 0) return "";
            if (text.Length <= max) return text;
            var suffix = "~" + ShortHash(text);
            if (max <= suffix.Length + 3) return text.Substring(0, max);
            var budget = max - suffix.Length;

            // Keep the distinguishing Japanese part of "English（Japanese）".
            var open = text.IndexOf('（');
            var close = text.LastIndexOf('）');
            if (open > 2 && close > open + 1)
            {
                var en = text.Substring(0, open).Trim();
                var jp = text.Substring(open + 1, close - open - 1).Trim();
                if (en.Length > 0 && jp.Length > 0)
                {
                    // Prefer clause-aligned truncation, like search title matching:
                    // keep the same number of comma/period clauses in both languages.
                    var enParts = SplitClauses(en);
                    var jpParts = SplitClauses(jp);
                    var aligned = "";
                    var pairCount = Math.Min(enParts.Count, jpParts.Count);
                    for (var k = 1; k <= pairCount; k++)
                    {
                        var enAligned = string.Concat(enParts.Take(k))
                            .TrimEnd(' ', ',', '，', '.', '。', '、', ';', '；', ':', '：');
                        var jpAligned = string.Concat(jpParts.Take(k))
                            .TrimEnd(' ', ',', '，', '.', '。', '、', ';', '；', ':', '：');
                        var candidate = enAligned + "（" + jpAligned + "）";
                        if (candidate.Length > budget) break;
                        aligned = candidate;
                    }
                    if (aligned.Length > 0) return aligned + suffix;

                    var inner = Math.Max(6, budget - 2);
                    var enBudget = Math.Max(3, inner * 3 / 5);
                    var jpBudget = Math.Max(3, inner - enBudget);
                    var enCut = SmartCut(en, enBudget);
                    var jpCut = SmartCut(jp, jpBudget);
                    var candidate2 = enCut + "（" + jpCut + "）";
                    if (candidate2.Length > budget)
                        candidate2 = SmartCut(candidate2, budget);
                    return candidate2 + suffix;
                }
            }
            return SmartCut(text, budget) + suffix;
        }

        private static string ShortenFileName(string fileName, int max)
        {
            var text = fileName ?? "";
            if (text.Length <= max || max <= 8) return TruncateWithHash(text, max);
            var ext = Path.GetExtension(text);
            var stem = Path.GetFileNameWithoutExtension(text);
            var tagMatch = Regex.Match(stem, @"((?:\s*\[[^\]]{1,80}\])+)\s*$");
            var tags = tagMatch.Success ? tagMatch.Value : "";
            var withoutTags = tagMatch.Success ? stem.Substring(0, tagMatch.Index) : stem;
            var numberMatch = Regex.Match(withoutTags, @"(\s+\d{1,3}(?:\.\d+)?)\s*$");
            var number = numberMatch.Success ? numberMatch.Groups[1].Value : "";
            var title = numberMatch.Success
                ? withoutTags.Substring(0, numberMatch.Index)
                : withoutTags;
            var suffix = number + tags;
            var titleLimit = max - ext.Length - suffix.Length;
            if (titleLimit >= 6)
                return TruncateWithHash(title.TrimEnd(), titleLimit) + suffix + ext;
            // Keep number/tags if at all possible; only drop the title down to a hash.
            if (max - ext.Length - suffix.Length >= 0)
                return ShortHash(title) + suffix + ext;
            return TruncateWithHash(stem, Math.Max(4, max - ext.Length)) + ext;
        }

        /// <summary>
        /// Keep the whole Windows path under 240 chars. Category names are fixed;
        /// the longest owner/series/file component is shortened with a stable hash.
        /// </summary>
        private static string PlannedPath(string rootPath, string[] folders, string fileName)
        {
            var parts = (folders ?? new string[0])
                .Concat(new[] { fileName })
                .ToArray();
            string Build() =>
                Path.Combine(new[] { rootPath }.Concat(parts).ToArray());
            var full = Build();
            var guard = 0;
            while (full.Length > 240 && guard++ < 32)
            {
                var index = -1;
                var longest = 0;
                for (var i = 1; i < parts.Length; i++)
                {
                    var isFile = i == parts.Length - 1;
                    var target = Math.Max(8, parts[i].Length - Math.Max(8, parts[i].Length / 5));
                    // Keep [language]/[Uncensored]/number tags in the file name as
                    // long as possible; shorten folders first.
                    if (isFile && target < 40 && parts.Length > 2) continue;
                    if (parts[i].Length <= longest) continue;
                    index = i;
                    longest = parts[i].Length;
                }
                if (index < 0) index = parts.Length - 1;
                var newTarget = Math.Max(8, parts[index].Length - Math.Max(8, parts[index].Length / 5));
                if (index == parts.Length - 1)
                    parts[index] = ShortenFileName(parts[index], newTarget);
                else
                    parts[index] = TruncateWithHash(parts[index], newTarget);
                full = Build();
            }
            return full;
        }

        private static string PlanPath(Gallery gallery, string root, string extension)
        {
            PathNaming.ResetNotes();
            var rootPath = (root ?? "").TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);

            // Whole magazine issues must resolve to one stable path no matter how
            // much metadata the candidate happened to hydrate (artists / jp title).
            var magazineValue = MagazineFolder(gallery);
            if (!string.IsNullOrWhiteSpace(magazineValue))
                return PlannedPath(
                    rootPath,
                    new[] { "COMIC", Sanitize(magazineValue) },
                    SanitizeFileName(MagazineFileBase(gallery), extension));

            var en = string.IsNullOrWhiteSpace(gallery.englishTitle) ? gallery.japaneseTitle : gallery.englishTitle;
            var jp = string.IsNullOrWhiteSpace(gallery.japaneseTitle) ? gallery.englishTitle : gallery.japaneseTitle;
            var enClean = CleanTitle(en);
            var jpClean = CleanTitle(jp);
            var enSeries = ParseSeries(enClean);
            var jpSeries = ParseSeries(jpClean);
            var seriesEn = enClean;
            var seriesJp = jpClean;
            var fileTitle = enClean;
            if (enSeries != null)
            {
                seriesEn = enSeries.Base;
                if (jpSeries != null && jpSeries.Index == enSeries.Index)
                    seriesJp = jpSeries.Base;
                fileTitle = seriesEn + " " + enSeries.Index.ToString("00");
            }
            else if (jpSeries != null && string.IsNullOrWhiteSpace(enClean))
            {
                seriesJp = jpSeries.Base;
                fileTitle = jpSeries.Base + " " + jpSeries.Index.ToString("00");
            }
            var fileSegment = SanitizeFileName(FileBase(gallery, fileTitle, jpClean), extension);

            var series = BilingualFolder(seriesEn, seriesJp);
            var artists = (gallery.artists ?? new List<string>())
                .Where(a => !string.IsNullOrWhiteSpace(a))
                .ToList();
            if (artists.Count > 0)
            {
                var artistRoot = Path.Combine(rootPath, "Artist");
                var artistName = PathNaming.ResolveFolder(artistRoot, ArtistFolderName(gallery, en, jp));
                var resolvedSeries = PathNaming.ResolveFolder(Path.Combine(artistRoot, artistName), series);
                return PlannedPath(
                    rootPath,
                    new[] { "Artist", artistName, resolvedSeries },
                    fileSegment);
            }

            var groupFolder = GroupFolderName(gallery, jp);
            if (!string.IsNullOrWhiteSpace(groupFolder))
                return PlannedPath(
                    rootPath,
                    new[] { "Groups", groupFolder, series },
                    fileSegment);

            return PlannedPath(rootPath, new[] { "Others", series }, fileSegment);
        }

        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        private static void EnableDpiAwareness()
        {
            try
            {
                // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
                if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
            }
            catch { }
            try { SetProcessDPIAware(); } catch { }
        }

        [STAThread]
        public static void Main()
        {
            ServicePointManager.DefaultConnectionLimit = 16;
            Task.Run((Action)SweepCoverCache);
            EnableDpiAwareness();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += (s, e) => { try { MessageBox.Show(e.Exception.ToString(), "多源作品下载器 - 错误"); } catch { } };
            AppDomain.CurrentDomain.UnhandledException += (s, e) => { try { MessageBox.Show((e.ExceptionObject ?? new Exception("未知错误")).ToString(), "多源作品下载器 - 错误"); } catch { } };
            Application.Run(new MainForm());
        }
    }
}



