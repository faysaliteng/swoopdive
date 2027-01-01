// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "SwoopCore",
    platforms: [.iOS("26.0"), .macOS("26.0")],
    products: [.library(name: "SwoopCore", targets: ["SwoopCore"])],
    targets: [
        .target(name: "SwoopCore", resources: [.process("Resources")]),
        .executableTarget(name: "swoop-try", dependencies: ["SwoopCore"]),
        .testTarget(name: "SwoopCoreTests", dependencies: ["SwoopCore"]),
    ]
)
