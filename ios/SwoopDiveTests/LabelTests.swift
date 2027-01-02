import Foundation
import Testing
@testable import SwoopDive

/** What is told to Apple about the app, and what the app really does, must be the same. */
@Suite struct LabelTests {
    /** Everything that may go to an AI service, or to us in a report, stands in the privacy list. Sound, place, card data and device numbers never leave the phone, so they must not stand there. */
    @Test func thePrivacyListIsWhole() throws {
        let f = try #require(Bundle.main.url(forResource: "PrivacyInfo", withExtension: "xcprivacy")), d = try #require(try PropertyListSerialization.propertyList(from: Data(contentsOf: f), format: nil) as? [String: Any]), all = try #require(d["NSPrivacyCollectedDataTypes"] as? [[String: Any]]), p = "NSPrivacyCollectedDataType"
        #expect(Set(all.compactMap { ($0[p] as? String)?.replacingOccurrences(of: p, with: "") }) == ["Name", "Contacts", "EmailsOrTextMessages", "PhotosorVideos", "OtherUserContent", "BrowsingHistory", "SearchHistory", "CustomerSupport", "OtherDataTypes"])
        for x in all { #expect(x["\(p)Linked"] as? Bool == true && x["\(p)Tracking"] as? Bool == false && x["\(p)Purposes"] as? [String] == ["\(p)PurposeAppFunctionality"], "\(x)") }; #expect(d["NSPrivacyTracking"] as? Bool == false)
    }
    /** Three numbers, as the store and the address for reports want them, and made for the iPhone only. */
    @Test func versionAndDevices() throws {
        let i = try #require(Bundle.main.infoDictionary); #expect((i["CFBundleShortVersionString"] as? String)?.split(separator: ".").compactMap { Int($0) }.count == 3); #expect(i["UIDeviceFamily"] as? [Int] == [1])
    }
}
