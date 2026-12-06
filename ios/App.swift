import UIKit
import WebKit

private let page = URL(string: "https://100ratings.github.io/arco-do-vale/")!

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = GameController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

final class GameController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let saveKey = "arco-do-vale.progresso"
    private let background = UIColor(red: 17/255, green: 31/255, blue: 39/255, alpha: 1)
    private var web: WKWebView!
    private var fellBack = false
    private var finished = false

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .bottom }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = background
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.limitsNavigationsToAppBoundDomains = true
        if let data = UserDefaults.standard.data(forKey: saveKey),
           let json = String(data: data, encoding: .utf8) {
            configuration.userContentController.addUserScript(WKUserScript(
                source: "window.__arcoNativeProgress = " + json + ";",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            ))
        }
        configuration.userContentController.add(self, name: "saveProgress")
        web = WKWebView(frame: view.bounds, configuration: configuration)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.backgroundColor = background
        web.underPageBackgroundColor = background
        web.isOpaque = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.navigationDelegate = self
        web.uiDelegate = self
        view.addSubview(web)
        web.load(URLRequest(url: page, cachePolicy: .reloadRevalidatingCacheData, timeoutInterval: 7))
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
            if let self = self, !self.finished { self.loadBundledGame() }
        }
    }

    private func loadBundledGame() {
        guard !fellBack,
              let file = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web") else { return }
        fellBack = true
        web.stopLoading()
        web.loadFileURL(file, allowingReadAccessTo: file.deletingLastPathComponent())
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { finished = true }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { loadBundledGame() }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if navigationResponse.isForMainFrame,
           let response = navigationResponse.response as? HTTPURLResponse, response.statusCode >= 400 {
            decisionHandler(.cancel)
            loadBundledGame()
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let trusted = origin.host == page.host || frame.request.url?.isFileURL == true
        decisionHandler(frame.isMainFrame && trusted ? .grant : .deny)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.name == "saveProgress",
              let state = message.body as? [String: Any],
              let data = try? JSONSerialization.data(withJSONObject: state),
              data.count < 4096, let json = String(data: data, encoding: .utf8) else { return }
        UserDefaults.standard.set(data, forKey: saveKey)
        let content = web.configuration.userContentController
        content.removeAllUserScripts()
        content.addUserScript(WKUserScript(
            source: "window.__arcoNativeProgress = " + json + ";",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
    }
}
