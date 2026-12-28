import SwiftUI
import WebKit
import AVFoundation

@main struct ClocktowerApp: App {
    var body: some Scene {
        WindowGroup {
            GameHost().ignoresSafeArea().statusBarHidden(true).persistentSystemOverlays(.hidden)
        }
    }
}

private struct GameHost: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> GameController { GameController() }
    func updateUIViewController(_ controller: GameController, context: Context) {}
}

private final class ScriptReceiver: NSObject, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    weak var owner: GameController?
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.receive(message)
    }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let owner, owner.trusted(message),
              let assets = owner.service, let name = message.body as? String else {
            replyHandler(nil,"无效的资源请求")
            return
        }
        Task { @MainActor in
            do {
                let data = try await Task.detached(priority:.userInitiated) { try assets.encoded(name) }.value
                replyHandler(data,nil)
            } catch { replyHandler(nil,"无法读取包内模型") }
        }
    }
}

final class GameController: UIViewController, WKNavigationDelegate {
    private let lan = LANChannel()
    private let status = UILabel()
    private let retry = UIButton(type: .system)
    private let loading = UIStackView()
    fileprivate var service: LocalAssets?
    private var origin: URL?
    private var web: WKWebView?
    private var watchdog: Task<Void,Never>?
    private var history: [[String:String]] = []
    private var firstFrame = false
    private var crashes = 0
    private let fields = ["settings","player","host"]
    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.bottom, .left, .right] }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red:0.045,green:0.088,blue:0.10,alpha:1)
        let title = UILabel()
        title.text = "钟 楼 行 动"
        title.font = .systemFont(ofSize:38,weight:.black)
        title.textColor = .white
        status.textColor = UIColor(red:0.95,green:0.78,blue:0.45,alpha:1)
        status.font = .systemFont(ofSize:15,weight:.medium)
        status.numberOfLines = 2
        status.textAlignment = .center
        retry.setTitle("重新载入", for:.normal)
        retry.tintColor = .white
        retry.addTarget(self, action:#selector(restart), for:.touchUpInside)
        loading.axis = .vertical
        loading.alignment = .center
        loading.spacing = 15
        loading.translatesAutoresizingMaskIntoConstraints = false
        [title,status,retry].forEach { loading.addArrangedSubview($0) }
        view.addSubview(loading)
        NSLayoutConstraint.activate([
            loading.centerXAnchor.constraint(equalTo:view.centerXAnchor),
            loading.centerYAnchor.constraint(equalTo:view.centerYAnchor),
            loading.widthAnchor.constraint(lessThanOrEqualTo:view.widthAnchor,multiplier:0.9)
        ])
        UIApplication.shared.isIdleTimerDisabled = true
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode:.default)
        let center = NotificationCenter.default
        center.addObserver(self,selector:#selector(resign),name:UIApplication.willResignActiveNotification,object:nil)
        center.addObserver(self,selector:#selector(activate),name:UIApplication.didBecomeActiveNotification,object:nil)
        lan.deliver = { [weak self] in self?.emit($0) }
        restart()
    }

    @objc private func resign() { emit(["op":"inactive"]) }
    @objc private func activate() {
        emit(["op":"active"])
    }

    @objc private func restart() {
        firstFrame = false
        watchdog?.cancel()
        lan.stop()
        web?.navigationDelegate = nil
        web?.removeFromSuperview()
        web = nil
        service = nil
        origin = nil
        loading.isHidden = false
        retry.isHidden = true
        status.text = "正在载入天赐庄"
        guard let root = Bundle.main.url(forResource:"Web", withExtension:nil) else {
            failed("未找到内置校园资源")
            return
        }
        watchdog = Task { [weak self] in
            try? await Task.sleep(nanoseconds:16_000_000_000)
            if !Task.isCancelled && self?.firstFrame == false {
                self?.failed("打开大厅超时，请重新载入")
            }
        }
        do {
            let entry = root.appendingPathComponent("index.html")
            service = try LocalAssets(root:root)
            origin = entry
            var seed = [String:String]()
            if let data = try? Data(contentsOf:root.appendingPathComponent("default.json")),
               let initial = try? JSONDecoder().decode([String:String].self,from:data) {
                seed["suggested"] = initial["suggested"]
            }
            for key in fields { seed[key] = UserDefaults.standard.string(forKey:"game."+key) }
            let json = String(decoding:try JSONEncoder().encode(seed),as:UTF8.self)
            let cfg = WKWebViewConfiguration()
            cfg.allowsInlineMediaPlayback = true
            cfg.mediaTypesRequiringUserActionForPlayback = []
            cfg.websiteDataStore = .nonPersistent()
            let proxy = ScriptReceiver()
            proxy.owner = self
            cfg.userContentController.add(proxy,name:"clock")
            cfg.userContentController.addScriptMessageHandler(proxy,contentWorld:.page,name:"clockModel")
            cfg.userContentController.addUserScript(WKUserScript(source:"window.clockInit="+json+";",injectionTime:.atDocumentStart,forMainFrameOnly:true))
            let w = WKWebView(frame:view.bounds,configuration:cfg)
            w.autoresizingMask = [.flexibleWidth,.flexibleHeight]
            w.navigationDelegate = self
            w.scrollView.contentInsetAdjustmentBehavior = .never
            w.scrollView.bounces = false
            w.scrollView.isScrollEnabled = false
            w.scrollView.pinchGestureRecognizer?.isEnabled = false
            w.allowsBackForwardNavigationGestures = false
            w.isOpaque = false
            w.backgroundColor = .clear
            w.isHidden = true
            web = w
            view.insertSubview(w,at:0)
            w.loadFileURL(entry,allowingReadAccessTo:root)
        } catch {
            failed("本机资源加载失败，请重试")
        }
    }

    private func failed(_ reason: String) {
        watchdog?.cancel()
        web?.isHidden = true
        loading.isHidden = false
        status.text = reason
        retry.isHidden = false
    }

    private func emit(_ payload: [String:Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject:payload) else { return }
        web?.evaluateJavaScript("window.clockReceive?.("+String(decoding:data,as:UTF8.self)+")",completionHandler:nil)
    }

    private func report(_ phase:String, _ detail:String) {
        let event = ["time":ISO8601DateFormatter().string(from:Date()),"phase":phase,"detail":String(detail.prefix(180))]
        history = Array(history.suffix(11)) + [event]
        // An on-device launch trace only. No chat, credentials, addresses or telemetry.
        if let dir = FileManager.default.urls(for:.documentDirectory,in:.userDomainMask).first,
           let data = try? JSONEncoder().encode(history) {
            try? data.write(to:dir.appendingPathComponent("Check.json"),options:.atomic)
        }
        if phase == "lobby" {
            firstFrame = true
            watchdog?.cancel()
            web?.isHidden = false
            loading.isHidden = true
            #if (DEBUG && targetEnvironment(simulator)) || CLOCK_QA
            if let web { runSmokeTest(web) }
            #endif
        } else if phase == "live" {
            crashes = 0
        } else if !firstFrame && (phase == "scriptError" || phase == "rejection") {
            failed("大厅加载出错，请重新载入")
        }
    }

    fileprivate func trusted(_ message:WKScriptMessage) -> Bool {
        guard message.webView === web, message.frameInfo.isMainFrame,
              let url = message.frameInfo.request.url, url.isFileURL, let origin else { return false }
        return url.standardizedFileURL == origin.standardizedFileURL
    }

    fileprivate func receive(_ message:WKScriptMessage) {
        guard trusted(message),
              let m = message.body as? [String:Any], let op = m["op"] as? String else { return }
        switch op {
        case "report":
            if let phase = m["phase"] as? String { report(phase,m["detail"] as? String ?? "") }
        case "save":
            if let key = m["key"] as? String, fields.contains(key),
               let json = m["json"] as? String, json.utf8.count < 8192 {
                UserDefaults.standard.set(json,forKey:"game."+key)
            }
        case "connectPublic":
            if let id = m["id"] as? Int, let room = m["room"] as? String { lan.connectPublic(id:id,room:room) }
        case "connect":
            if let id = m["id"] as? Int, let host = m["host"] as? String { lan.connect(id:id,host:host) }
        case "send":
            if let id = m["id"] as? Int, let text = m["text"] as? String { lan.write(id:id,text:text) }
        case "disconnect":
            if let id = m["id"] as? Int { lan.stop(id:id,leaving:m["leaving"] as? Bool ?? true) }
        case "scan":
            guard presentedViewController == nil else { return }
            let scanner = InviteScanner()
            scanner.modalPresentationStyle = .fullScreen
            scanner.finished = { [weak self] value,error in
                self?.emit(["op":"scan","value":value ?? "","error":error ?? ""])
            }
            present(scanner, animated:true)
        case "copy":
            if let value = m["value"] as? String { UIPasteboard.general.string = String(value.prefix(200)) }
        case "tap":
            UIImpactFeedbackGenerator(style:.light).impactOccurred()
        default:break
        }
    }

    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        if let url = action.request.url, let origin,
           url.isFileURL, url.standardizedFileURL == origin.standardizedFileURL, action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
            return
        }
        if action.navigationType == .linkActivated, let url = action.request.url,
           ["https://x.com/zhulin014","https://www.xiaohongshu.com/user/profile/5ca0cb8a00000000160214f5"].contains(url.absoluteString) {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        lan.stop()
        crashes += 1
        report("terminated","WebKit")
        if crashes < 2 { restart() } else { failed("图形资源已释放，重新载入后可降低画质") }
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed("无法打开本机大厅，请重试") }
    }
    func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed("本机资源读取中断，请重试") }
    }
}
