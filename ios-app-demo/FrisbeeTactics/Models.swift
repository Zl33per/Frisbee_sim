import Foundation
import CoreGraphics
import UniformTypeIdentifiers

enum TeamSide: String, Codable, CaseIterable {
    case red
    case blue

    var title: String {
        switch self {
        case .red: return "Red"
        case .blue: return "Blue"
        }
    }
}

struct PercentPoint: Codable, Hashable {
    var x: Double
    var y: Double

    func clamped() -> PercentPoint {
        PercentPoint(x: min(100, max(0, x)), y: min(100, max(0, y)))
    }
}

struct BoardState: Codable, Hashable {
    var disc: PercentPoint
    var red: [Int: PercentPoint]
    var blue: [Int: PercentPoint]

    static var empty: BoardState {
        BoardState(disc: PercentPoint(x: 50, y: 50), red: [:], blue: [:])
    }
}

struct TacticNodePayload: Codable {
    var frames: [BoardState]
    var forkIndex: Int?
    var nextBranchID: Int
    var branches: [String: TacticNodePayload]
}

struct TacticDocumentPayload: Codable {
    static let format = "frisbee-tactic-v1"

    var format: String = TacticDocumentPayload.format
    var name: String
    var savedAt: TimeInterval
    var tree: TacticNodePayload
}

struct SavedTactic: Identifiable, Codable, Hashable {
    var id: UUID
    var name: String
    var savedAt: Date
    var tree: TacticNodePayload

    init(id: UUID = UUID(), name: String, savedAt: Date = .now, tree: TacticNodePayload) {
        self.id = id
        self.name = name
        self.savedAt = savedAt
        self.tree = tree
    }
}

struct ExportDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }

    var payload: TacticDocumentPayload

    init(payload: TacticDocumentPayload) {
        self.payload = payload
    }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else {
            throw CocoaError(.fileReadCorruptFile)
        }
        self.payload = try JSONDecoder().decode(TacticDocumentPayload.self, from: data)
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return .init(regularFileWithContents: try encoder.encode(payload))
    }
}

final class TacticNode {
    var frames: [BoardState] = []
    var forkIndex: Int?
    var branches: [Int: TacticNode] = [:]
    var nextBranchID: Int = 1
    weak var parent: TacticNode?
    var hasMoved = false

    init(parent: TacticNode? = nil) {
        self.parent = parent
    }

    func deepClone(parent: TacticNode? = nil) -> TacticNode {
        let clone = TacticNode(parent: parent)
        clone.frames = frames
        clone.forkIndex = forkIndex
        clone.nextBranchID = nextBranchID
        clone.hasMoved = hasMoved
        for key in branches.keys.sorted() {
            clone.branches[key] = branches[key]?.deepClone(parent: clone)
        }
        return clone
    }

    func toPayload() -> TacticNodePayload {
        var payloadBranches: [String: TacticNodePayload] = [:]
        for key in branches.keys.sorted() {
            if let node = branches[key] {
                payloadBranches[String(key)] = node.toPayload()
            }
        }
        return TacticNodePayload(
            frames: frames,
            forkIndex: forkIndex,
            nextBranchID: nextBranchID,
            branches: payloadBranches
        )
    }

    static func fromPayload(_ payload: TacticNodePayload, parent: TacticNode? = nil) -> TacticNode {
        let node = TacticNode(parent: parent)
        node.frames = payload.frames
        node.forkIndex = payload.forkIndex
        node.nextBranchID = payload.nextBranchID
        for key in payload.branches.keys.compactMap(Int.init).sorted() {
            guard let child = payload.branches[String(key)] else { continue }
            node.branches[key] = TacticNode.fromPayload(child, parent: node)
        }
        return node
    }
}

struct PlaybackBranchRequest: Identifiable {
    let id = UUID()
    let forkNumber: Int
    let options: [Int]
}
