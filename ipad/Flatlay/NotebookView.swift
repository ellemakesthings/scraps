import SwiftUI
import UniformTypeIdentifiers
import WebKit
import os

private let log = Logger(subsystem: "com.elle.flatlaynotebook", category: "web")

/// The notebook: bundled web files served over flatlay:// (so IndexedDB, fetch and canvas behave like a real origin),
/// with zoom, bounce, link previews and the long-press menus all turned off.
struct NotebookView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let c = context.coordinator
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        config.websiteDataStore = .default()                 // persistent; mirrored to disk as well (Mirror.swift)
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsInlineMediaPlayback = true
        config.dataDetectorTypes = []
        config.suppressesIncrementalRendering = true         // no half-built frames; the page fades itself in
        config.userContentController.addScriptMessageHandler(c, contentWorld: .page, name: "flatlay")
        c.installScripts(config.userContentController)

        let web = WKWebView(frame: .zero, configuration: config)
        let desk = Coordinator.deskColor
        web.isOpaque = false
        web.backgroundColor = desk
        web.underPageBackgroundColor = desk
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        #if DEBUG
        web.isInspectable = true                             // Safari ▸ Develop ▸ iPad, for checking on device
        #endif
        web.navigationDelegate = c
        web.uiDelegate = c
        web.accessibilityIdentifier = "notebook"

        let scroll = web.scrollView
        scroll.isScrollEnabled = false
        scroll.bounces = false
        scroll.contentInsetAdjustmentBehavior = .never
        scroll.minimumZoomScale = 1
        scroll.maximumZoomScale = 1
        scroll.delegate = c
        scroll.pinchGestureRecognizer?.isEnabled = false

        // Apple Pencil double-tap and (Pencil Pro) squeeze swap the point for the eraser
        web.addInteraction(UIPencilInteraction(delegate: c))

        c.web = web
        c.observe()
        web.load(URLRequest(url: BundleSchemeHandler.home))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate, UIScrollViewDelegate,
                             UIPencilInteractionDelegate, UIDocumentPickerDelegate {
        weak var web: WKWebView?
        private var exporting = false

        // MARK: scripts

        /// The mirror's state goes in first (so the bridge can tell whether storage was cleared), then the bridge.
        func installScripts(_ content: WKUserContentController) {
            content.removeAllUserScripts()
            let info = Mirror.shared.bootInfo
            let token = info.token.map { "\"\($0)\"" } ?? "null"
            content.addUserScript(WKUserScript(source: "window.__flatlayMirror = { token: \(token), records: \(info.records) };",
                                               injectionTime: .atDocumentStart, forMainFrameOnly: true))
            if let url = Bundle.main.url(forResource: "bridge", withExtension: "js"), let js = try? String(contentsOf: url, encoding: .utf8) {
                content.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            }
        }

        private func reloadNotebook() {
            guard let web else { return }
            installScripts(web.configuration.userContentController)
            web.load(URLRequest(url: BundleSchemeHandler.home))
        }

        // MARK: messages from bridge.js (each one may answer)

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                                   replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
            guard let body = message.body as? [String: Any], let kind = body["kind"] as? String else { return replyHandler(nil, nil) }
            switch kind {
            case "log", "warn", "error":
                let text = (body["text"] as? String) ?? ""
                if kind == "error" { log.error("\(text, privacy: .public)") } else if kind == "warn" { log.warning("\(text, privacy: .public)") } else { log.info("\(text, privacy: .public)") }
                replyHandler(nil, nil)

            case "mirror":
                Mirror.shared.apply(clears: body["clears"] as? [String] ?? [], records: body["records"] as? [[String: Any]] ?? [],
                                    local: body["local"] as? String) { token in replyHandler(token, nil) }

            case "mirrorRead":
                Mirror.shared.dump { replyHandler($0, nil) }

            case "pickPhoto":
                guard let web, let host = web.window?.rootViewController?.topMost else { return replyHandler(nil, nil) }
                PhotoSource.pick(host: host, sourceView: web, anchor: Self.rect(body["rect"])) { url in
                    replyHandler(url.map { ["photo": $0] }, nil)
                }

            case "share":
                let files = (body["files"] as? [[String: Any]]) ?? []
                shareFiles(files, anchor: Self.rect(body["rect"])) { replyHandler($0, nil) }

            case "backup":
                let anchor = Self.rect(body["rect"])
                if body["action"] as? String == "import" { pickBackup() } else { exportBackup(anchor: anchor) }
                replyHandler(nil, nil)

            default:
                replyHandler(nil, nil)
            }
        }

        private static func rect(_ any: Any?) -> CGRect {
            guard let r = any as? [String: Any] else { return .zero }
            func n(_ k: String) -> CGFloat { CGFloat((r[k] as? NSNumber)?.doubleValue ?? 0) }
            return CGRect(x: n("x"), y: n("y"), width: n("width"), height: n("height"))
        }

        // MARK: backups

        private func exportBackup(anchor: CGRect) {
            guard !exporting, let web else { return }
            exporting = true
            Mirror.shared.exportFile { [weak self] result in
                guard let self else { return }
                self.exporting = false
                switch result {
                case .success(let url):
                    let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                    share.popoverPresentationController?.sourceView = web
                    share.popoverPresentationController?.sourceRect = anchor
                    web.window?.rootViewController?.topMost.present(share, animated: true)
                case .failure(let error):
                    self.alert("Couldn't save a copy", error.localizedDescription)
                }
            }
        }

        /// Exports from the notebook: write them to a fresh temp folder and hand them to the share sheet.
        private func shareFiles(_ files: [[String: Any]], anchor: CGRect, done: @escaping (Bool) -> Void) {
            guard let web, !files.isEmpty else { return done(false) }
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent("export-" + UUID().uuidString.prefix(8), isDirectory: true)
            DispatchQueue.global(qos: .userInitiated).async {
                try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                var urls: [URL] = []
                for f in files {
                    guard let name = f["name"] as? String, let b64 = f["data"] as? String, let data = Data(base64Encoded: b64) else { continue }
                    let safe = name.replacingOccurrences(of: "/", with: "-")
                    let url = dir.appendingPathComponent(safe)
                    if (try? data.write(to: url, options: .atomic)) != nil { urls.append(url) }
                }
                DispatchQueue.main.async {
                    guard !urls.isEmpty else { return done(false) }
                    let share = UIActivityViewController(activityItems: urls, applicationActivities: nil)
                    share.popoverPresentationController?.sourceView = web
                    share.popoverPresentationController?.sourceRect = anchor == .zero ? CGRect(x: web.bounds.midX, y: web.bounds.maxY - 40, width: 1, height: 1) : anchor
                    share.completionWithItemsHandler = { _, completed, _, _ in try? FileManager.default.removeItem(at: dir); done(completed) }
                    web.window?.rootViewController?.topMost.present(share, animated: true)
                }
            }
        }

        private func pickBackup() {
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: true)
            picker.delegate = self
            web?.window?.rootViewController?.topMost.present(picker, animated: true)
        }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            guard let url = urls.first else { return }
            do {
                let (summary, obj) = try Mirror.shared.inspect(url)
                let when = Self.prettyDate(summary.exportedAt)
                let ask = UIAlertController(title: "Restore this notebook?",
                                            message: "The copy from \(when) (\(summary.records) things) will replace everything in the notebook now. The current notebook is kept aside until the next restore.",
                                            preferredStyle: .alert)
                ask.addAction(UIAlertAction(title: "Cancel", style: .cancel))
                ask.addAction(UIAlertAction(title: "Restore", style: .destructive) { _ in
                    do { try Mirror.shared.replace(with: obj); self.reloadNotebook() } catch { self.alert("Couldn't restore", error.localizedDescription) }
                })
                web?.window?.rootViewController?.topMost.present(ask, animated: true)
            } catch {
                alert("Couldn't open that file", error.localizedDescription)
            }
        }

        private static func prettyDate(_ iso: String) -> String {
            guard let d = ISO8601DateFormatter().date(from: iso) else { return "an earlier day" }
            return d.formatted(date: .abbreviated, time: .shortened)
        }

        private func alert(_ title: String, _ text: String) {
            let a = UIAlertController(title: title, message: text, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "OK", style: .default))
            web?.window?.rootViewController?.topMost.present(a, animated: true)
        }

        // MARK: app lifecycle, keyboard

        func observe() {
            let nc = NotificationCenter.default
            nc.addObserver(self, selector: #selector(willResign), name: UIApplication.willResignActiveNotification, object: nil)
            nc.addObserver(self, selector: #selector(didBackground), name: UIApplication.didEnterBackgroundNotification, object: nil)
            nc.addObserver(self, selector: #selector(keyboard(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
            nc.addObserver(self, selector: #selector(keyboard(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
        }

        /// Leaving the app: write everything to disk, and remember the desk's colour for the next launch.
        @objc private func willResign() {
            flush()
            rememberDesk()
        }

        private var flushTask: UIBackgroundTaskIdentifier = .invalid
        @objc private func didBackground() {
            endFlushTask()
            flushTask = UIApplication.shared.beginBackgroundTask(withName: "flatlay-flush") { [weak self] in self?.endFlushTask() }
            flush { [weak self] in self?.endFlushTask() }
        }
        private func endFlushTask() {
            guard flushTask != .invalid else { return }
            UIApplication.shared.endBackgroundTask(flushTask)
            flushTask = .invalid
        }

        private func flush(then: (() -> Void)? = nil) {
            guard let web else { then?(); return }
            web.callAsyncJavaScript("await window.FlatlayApp?.flush?.()", arguments: [:], in: nil, in: .page) { _ in then?() }
        }

        @objc private func keyboard(_ n: Notification) {
            guard let web, let window = web.window else { return }
            let end = (n.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue ?? .zero
            let dur = (n.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? NSNumber)?.doubleValue ?? 0.25
            var overlap: CGFloat = 0
            if n.name != UIResponder.keyboardWillHideNotification {
                let kb = web.convert(window.convert(end, from: window.screen.coordinateSpace), from: window)
                overlap = max(0, web.bounds.intersection(kb).height)
            }
            web.evaluateJavaScript("window.FlatlayApp?.keyboard?.(\(Int(overlap)), \(Int(dur * 1000)))")
        }

        // MARK: the desk colour (the web view's backdrop at launch, so the first frame matches)

        static let deskKey = "deskColor"
        static var deskColor: UIColor {
            if let hex = UserDefaults.standard.string(forKey: deskKey), let c = UIColor(hex: hex) { return c }
            return UIColor(named: "LaunchBackground") ?? .lightGray
        }

        private func rememberDesk() {
            guard let web, web.bounds.width > 0 else { return }
            let cfg = WKSnapshotConfiguration()
            cfg.rect = CGRect(x: 0, y: 0, width: 60, height: web.bounds.height)   // the desk's left edge (the book is centred)
            cfg.snapshotWidth = 12
            web.takeSnapshot(with: cfg) { image, _ in
                guard let hex = image?.averageHex else { return }
                UserDefaults.standard.set(hex, forKey: Self.deskKey)
            }
        }

        // MARK: navigation

        // links out of the notebook (a sticker's source page) open in Safari, never inside the app
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.cancel) }
            if ["flatlay", "about", "blob", "data"].contains(url.scheme ?? "") { return decisionHandler(.allow) }
            if action.navigationType == .linkActivated || action.targetFrame == nil { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { UIApplication.shared.open(url) }
            return nil
        }
        // if iOS reclaims the web content process (memory pressure), bring the notebook straight back
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            log.error("web content process terminated; reloading")
            reloadNotebook()
        }

        // MARK: scrolling: never (WebKit nudges the page to reveal a focused field; the notebook does that itself)

        func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }
        func scrollViewDidScroll(_ scrollView: UIScrollView) {
            if scrollView.contentOffset != .zero { scrollView.contentOffset = .zero }
        }

        // MARK: Pencil gestures

        // honour Settings ▸ Apple Pencil, but anything other than "off" toggles the eraser (the notebook has no palette)
        func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveTap tap: UIPencilInteraction.Tap) {
            if UIPencilInteraction.preferredTapAction != .ignore { toggleErase() }
        }
        func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveSqueeze squeeze: UIPencilInteraction.Squeeze) {
            if squeeze.phase == .ended, UIPencilInteraction.preferredSqueezeAction != .ignore { toggleErase() }
        }
        private func toggleErase() {
            web?.evaluateJavaScript("window.FlatlayPencil && window.FlatlayPencil.toggleErase()")
        }
    }
}

extension UIViewController {
    /// The controller currently on top (alerts and sheets present from here).
    var topMost: UIViewController { presentedViewController?.topMost ?? self }
}

extension UIColor {
    convenience init?(hex: String) {
        let s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(red: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
}

extension UIImage {
    /// The average colour, as #rrggbb.
    var averageHex: String? {
        guard let cg = cgImage else { return nil }
        var px = [UInt8](repeating: 0, count: 4)
        guard let ctx = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                                  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.interpolationQuality = .medium
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        return String(format: "#%02x%02x%02x", px[0], px[1], px[2])
    }
}
