import Foundation

/// A copy of the notebook's IndexedDB on disk: one file per record, kept up to date as the notebook changes.
/// iOS may clear a web view's storage under pressure; the mirror brings the notebook back on the next launch.
/// Backups ("save a copy" / "restore") are made from and into the mirror.
///
/// Layout (Application Support/Mirror):
///   _token        a random id; the web view keeps the same id in localStorage, so a missing id means storage was cleared
///   _local.json   the notebook's localStorage (settings, view, prints groups…)
///   s_<store>/<key>.json   one record (store and key names base64url-encoded)
final class Mirror {
    static let shared = Mirror()
    static let format = "flatlay-notebook"

    private let fm = FileManager.default
    let root: URL
    private let queue = DispatchQueue(label: "com.elle.flatlay.mirror")

    private init() {
        let support = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        root = support.appendingPathComponent("Mirror", isDirectory: true)
        try? fm.createDirectory(at: root, withIntermediateDirectories: true)
    }

    private var tokenURL: URL { root.appendingPathComponent("_token") }
    private var localURL: URL { root.appendingPathComponent("_local.json") }

    var token: String? { try? String(contentsOf: tokenURL, encoding: .utf8) }

    /// What the web view needs to know at launch (injected before any script runs).
    var bootInfo: (token: String?, records: Int) { queue.sync { (token, storeDirs().reduce(0) { $0 + records(in: $1.dir).count }) } }

    // MARK: writing

    /// Apply a batch of changes from the web view. Returns the mirror's token.
    func apply(clears: [String], records: [[String: Any]], local: String?, completion: @escaping (String) -> Void) {
        queue.async { [self] in
            for store in clears { try? fm.removeItem(at: dir(for: store)) }
            for r in records {
                guard let store = r["store"] as? String, let key = r["key"] as? String else { continue }
                let d = dir(for: store)
                let file = d.appendingPathComponent(Self.encode(key) + ".json")
                if let value = r["value"] as? String {
                    try? fm.createDirectory(at: d, withIntermediateDirectories: true)
                    try? Data(value.utf8).write(to: file, options: .atomic)
                } else {
                    try? fm.removeItem(at: file)
                }
            }
            if let local { try? Data(local.utf8).write(to: localURL, options: .atomic) }
            let t = token ?? {
                let t = UUID().uuidString
                try? t.write(to: tokenURL, atomically: true, encoding: .utf8)
                return t
            }()
            DispatchQueue.main.async { completion(t) }
        }
    }

    // MARK: reading

    /// Everything, for restoring the web view: { stores: { name: [json] }, local: json, token }
    func dump(completion: @escaping ([String: Any]) -> Void) {
        queue.async { [self] in
            var stores: [String: [String]] = [:]
            for (name, d) in storeDirs() {
                stores[name] = records(in: d).compactMap { try? String(contentsOf: $0.url, encoding: .utf8) }
            }
            let local = (try? String(contentsOf: localURL, encoding: .utf8)) ?? "{}"
            let out: [String: Any] = ["stores": stores, "local": local, "token": token ?? ""]
            DispatchQueue.main.async { completion(out) }
        }
    }

    // MARK: backup files

    /// One JSON file with the whole notebook: { format, version, exportedAt, stores: { name: { key: record } }, local }
    func exportFile(completion: @escaping (Result<URL, Error>) -> Void) {
        queue.async { [self] in
            do {
                let day = ISO8601DateFormatter.string(from: Date(), timeZone: .current, formatOptions: [.withFullDate])
                let out = fm.temporaryDirectory.appendingPathComponent("Flatlay Notebook \(day).json")
                try? fm.removeItem(at: out)
                fm.createFile(atPath: out.path, contents: nil)
                let h = try FileHandle(forWritingTo: out)
                defer { try? h.close() }
                func w(_ s: String) throws { try h.write(contentsOf: Data(s.utf8)) }
                let stamp = ISO8601DateFormatter().string(from: Date())
                try w("{\"format\":\"\(Self.format)\",\"version\":1,\"exportedAt\":\"\(stamp)\",\"stores\":{")
                for (i, (name, d)) in storeDirs().enumerated() {
                    try w((i > 0 ? "," : "") + json(name) + ":{")
                    for (j, rec) in records(in: d).enumerated() {
                        try w((j > 0 ? "," : "") + json(rec.key) + ":")
                        try h.write(contentsOf: try Data(contentsOf: rec.url))
                    }
                    try w("}")
                }
                let local = (try? String(contentsOf: localURL, encoding: .utf8)) ?? "{}"
                try w("},\"local\":" + local + "}")
                DispatchQueue.main.async { completion(.success(out)) }
            } catch {
                DispatchQueue.main.async { completion(.failure(error)) }
            }
        }
    }

    struct Summary { let records: Int; let exportedAt: String }

    /// Check a backup file before replacing anything.
    func inspect(_ url: URL) throws -> (Summary, [String: Any]) {
        let data = try Data(contentsOf: url)
        guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              obj["format"] as? String == Self.format,
              let stores = obj["stores"] as? [String: [String: Any]] else {
            throw NSError(domain: "Flatlay", code: 1, userInfo: [NSLocalizedDescriptionKey: "That file isn't a Flatlay notebook."])
        }
        let n = stores.values.reduce(0) { $0 + $1.count }
        return (Summary(records: n, exportedAt: obj["exportedAt"] as? String ?? ""), obj)
    }

    /// Replace the mirror with a backup. The current mirror is kept as Mirror.previous, just in case.
    /// A new token makes the web view restore from the mirror on its next load.
    func replace(with obj: [String: Any]) throws {
        try queue.sync {
            let stores = obj["stores"] as? [String: [String: Any]] ?? [:]
            let previous = root.deletingLastPathComponent().appendingPathComponent("Mirror.previous", isDirectory: true)
            try? fm.removeItem(at: previous)
            try fm.moveItem(at: root, to: previous)
            try fm.createDirectory(at: root, withIntermediateDirectories: true)
            for (name, recs) in stores {
                let d = dir(for: name)
                try fm.createDirectory(at: d, withIntermediateDirectories: true)
                for (key, value) in recs {
                    let data = try JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed])
                    try data.write(to: d.appendingPathComponent(Self.encode(key) + ".json"), options: .atomic)
                }
            }
            let local = obj["local"] ?? [String: Any]()
            try JSONSerialization.data(withJSONObject: local, options: [.fragmentsAllowed]).write(to: localURL, options: .atomic)
            try UUID().uuidString.write(to: tokenURL, atomically: true, encoding: .utf8)
        }
    }

    // MARK: helpers

    private func dir(for store: String) -> URL { root.appendingPathComponent("s_" + Self.encode(store), isDirectory: true) }

    private func storeDirs() -> [(name: String, dir: URL)] {
        let items = (try? fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
        return items.compactMap { u in
            let n = u.lastPathComponent
            guard n.hasPrefix("s_"), let name = Self.decode(String(n.dropFirst(2))) else { return nil }
            return (name, u)
        }.sorted { $0.name < $1.name }
    }

    private func records(in dir: URL) -> [(key: String, url: URL)] {
        let items = (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        return items.compactMap { u in
            guard u.pathExtension == "json", let key = Self.decode(u.deletingPathExtension().lastPathComponent) else { return nil }
            return (key, u)
        }
    }

    private func json(_ s: String) -> String {
        String(data: (try? JSONSerialization.data(withJSONObject: s, options: [.fragmentsAllowed])) ?? Data("\"\"".utf8), encoding: .utf8) ?? "\"\""
    }

    static func encode(_ s: String) -> String {
        Data(s.utf8).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    static func decode(_ s: String) -> String? {
        var b = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while b.count % 4 != 0 { b += "=" }
        return Data(base64Encoded: b).flatMap { String(data: $0, encoding: .utf8) }
    }
}
