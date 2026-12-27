import SwiftUI
import WebKit
import UserNotifications

@main
struct DeohaneunChurchCallApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
        return true
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .badge, .list])
    }
}

struct ContentView: View {
    var body: some View {
        ZStack {
            Color(red: 4/255, green: 18/255, blue: 12/255).ignoresSafeArea()
            ChurchCallWebView(url: URL(string: "https://yj102977-pixel.github.io/deohaneun-apps/call/")!)
                .ignoresSafeArea(.container, edges: .bottom)
        }
    }
}

struct ChurchCallWebView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 4/255, green: 18/255, blue: 12/255, alpha: 1)
        webView.scrollView.backgroundColor = UIColor(red: 4/255, green: 18/255, blue: 12/255, alpha: 1)
        webView.scrollView.bounces = false
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            if let reqUrl = navigationAction.request.url,
               let host = reqUrl.host?.lowercased(),
               host != "yj102977-pixel.github.io",
               navigationAction.navigationType == .linkActivated {
                UIApplication.shared.open(reqUrl)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }
    }
}
