import Foundation

/// LAN accepts private IPv4 addresses. Internet sessions use one fixed TLS host.
@MainActor final class LANChannel {
    var deliver: (([String: Any]) -> Void)?
    private var current = 0
    private var socket: URLSessionWebSocketTask?
    private var session: URLSession?
    private var receiver: Task<Void,Never>?
    private var writer: Task<Void,Never>?
    private var queue: [String] = []

    static func url(for address: String) -> URL? {
        let parts = address.split(separator: ":", omittingEmptySubsequences: false)
        guard parts.count == 2, let port = UInt16(parts[1]), port > 0 else { return nil }
        let raw = parts[0].split(separator: ".", omittingEmptySubsequences: false)
        let octets = raw.compactMap { UInt8($0) }
        guard raw.count == 4, octets.count == 4,
              octets[0] == 10 || (octets[0] == 192 && octets[1] == 168) ||
              (octets[0] == 172 && (16...31).contains(octets[1])) else { return nil }
        let host = octets.map(String.init).joined(separator: ".")
        guard address == "\(host):\(port)" else { return nil }
        return URL(string: "ws://\(host):\(port)/play")
    }

    static func publicURL(room: String) -> URL? {
        guard room == "new" || (room.utf8.count == 6 && room.utf8.allSatisfy({ (48...57).contains($0) || (65...70).contains($0) })) else { return nil }
        return URL(string:"wss://suda.halili.win/fps/play/\(room)")
    }

    func connect(id: Int, host: String) {
        open(id:id, target:Self.url(for:host), internet:false)
    }

    func connectPublic(id: Int, room: String) {
        open(id:id, target:Self.publicURL(room:room), internet:true)
    }

    private func open(id: Int, target: URL?, internet: Bool) {
        stop()
        current = id
        guard let target else {
            fail(internet ? "无效的公网房间码。" : "仅支持 Mac 局域网地址。")
            return
        }
        let cfg = URLSessionConfiguration.ephemeral
        cfg.allowsCellularAccess = internet
        cfg.httpShouldSetCookies = false
        cfg.urlCache = nil
        cfg.timeoutIntervalForRequest = 12
        cfg.waitsForConnectivity = true
        if !internet { cfg.connectionProxyDictionary = [:] }
        let session = URLSession(configuration: cfg, delegate: NoRedirect(), delegateQueue: nil)
        self.session = session
        let channel = session.webSocketTask(with: target)
        channel.maximumMessageSize = 1_048_576
        socket = channel
        channel.resume()
        // Wait for the server's "hello" before issuing the first game command.
        receiver = Task { [weak self, weak channel] in
            guard let channel else { return }
            do {
                while !Task.isCancelled {
                    let message = try await channel.receive()
                    guard let self, self.socket === channel else { return }
                    if case .string(let text) = message {
                        self.deliver?(["op":"message","id":id,"text":text])
                    }
                }
            } catch {
                guard let self, self.socket === channel else { return }
                self.fail(internet ? "无法连接公网房间，请检查网络后重试。" : "无法连接 Mac，请检查同一 Wi-Fi、地址和本地网络权限。")
            }
        }
    }

    func write(id: Int, text: String) {
        guard let channel = socket, current == id, text.utf8.count <= 4096 else { return }
        guard queue.count < 90 else { fail("网络繁忙，请重新连接。");return }
        queue.append(text)
        if writer != nil { return }
        writer = Task { [weak self, weak channel] in
            guard let self, let channel else { return }
            do {
                while self.socket === channel && !self.queue.isEmpty {
                    let line = self.queue.removeFirst()
                    try await channel.send(.string(line))
                }
                if self.socket === channel { self.writer = nil }
            } catch {
                if self.socket === channel { self.fail("发送中断，请检查网络。") }
            }
        }
    }

    private func fail(_ reason: String) {
        let code = socket?.closeCode.rawValue ?? 1006
        let id = current
        stop()
        deliver?(["op":"closed","id":id,"reason":reason,"code":code])
    }

    func stop(id: Int? = nil, leaving: Bool = true) {
        guard id == nil || current == id else { return }
        let old = socket
        socket = nil
        receiver?.cancel()
        receiver = nil
        writer?.cancel()
        writer = nil
        queue.removeAll()
        // On an intentional exit make sure the server releases our seat.
        // The normal leave command is idempotent on the Mac.
        if let old, id != nil, leaving, old.state == .running, let session {
            old.send(.string("{\"type\":\"leave\"}")) { _ in
                old.cancel(with: .normalClosure, reason: nil)
                session.invalidateAndCancel()
            }
        } else {
            old?.cancel(with: .goingAway, reason: nil)
            session?.invalidateAndCancel()
        }
        session = nil
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
