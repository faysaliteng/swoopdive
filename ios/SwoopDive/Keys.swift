import Foundation
import Security

/** Keys of AI services: only in the iPhone's Keychain, only on this iPhone, in no backup and in no file. */
enum Keys {
    struct Wrong: LocalizedError { let code: OSStatus; var errorDescription: String? { "The iPhone's Keychain did not take the key (\(code))." } }
    private static func ask(_ id: String) -> [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "SwoopDive AI key", kSecAttrAccount as String: id] }
    static func read(_ id: String) -> String? { var q = ask(id); q[kSecReturnData as String] = true; var r: CFTypeRef?; guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }; return String(data: d, encoding: .utf8) }
    static func write(_ id: String, _ key: String) throws {
        SecItemDelete(ask(id) as CFDictionary); guard !key.isEmpty else { return }
        var q = ask(id); q[kSecValueData as String] = Data(key.utf8); q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly; q[kSecAttrSynchronizable as String] = false
        let s = SecItemAdd(q as CFDictionary, nil); if s != errSecSuccess { throw Wrong(code: s) }
    }
}
