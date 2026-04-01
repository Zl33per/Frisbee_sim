import Foundation
import SwiftUI

@MainActor
final class TacticsViewModel: ObservableObject {
    let maxPerTeam = 10
    let sampleNanoseconds: UInt64 = 40_000_000

    @Published var board = BoardState.empty
    @Published var redNumbers: [Int] = []
    @Published var blueNumbers: [Int] = []
    @Published var isRecording = false
    @Published var isPlaying = false
    @Published var playFinished = false
    @Published var isPlaybackPaused = false
    @Published var currentTacticName = ""
    @Published var tacticSaved = false
    @Published var branchHint = ""
    @Published var playbackSpeed: Double
    @Published var library: [SavedTactic]
    @Published var pendingBranchRequest: PlaybackBranchRequest?
    @Published var pendingSavePrompt = false
    @Published var pendingImportError: String?

    private let store = TacticsStore()
    private var recordTimer: Timer?
    private var recordRoot: TacticNode?
    private var currentNode: TacticNode?
    private var lastTacticTree: TacticNode?
    private var playbackTask: Task<Void, Never>?
    private var playbackTimeline: [BoardState] = []
    private var playbackIndex = 0
    private var branchChoiceContinuation: CheckedContinuation<Int, Never>?
    private var shouldStartRecordingAfterSave = false

    init() {
        self.library = store.loadLibrary()
        self.playbackSpeed = store.loadSpeed()
        if self.library.isEmpty {
            self.library = SampleData.makeSavedTactics()
            store.saveLibrary(self.library)
        }
    }

    var statusText: String {
        if isRecording { return "Recording · Red \(redNumbers.count) Blue \(blueNumbers.count)" }
        if isPlaying { return "Playing" }
        return "Edit Mode · Red \(redNumbers.count) Blue \(blueNumbers.count)"
    }

    var canPlay: Bool { lastTacticTree?.frames.isEmpty == false }
    var canSave: Bool { !isRecording && canPlay }
    var canFork: Bool { isRecording && !isPlaying }
    var canEndBranch: Bool { isRecording && !isPlaying && currentNode?.parent?.forkIndex != nil }
    var canExport: Bool { !isRecording && !isPlaying && canPlay }
    var canImport: Bool { !isRecording && !isPlaying }
    var canRewind: Bool { !playbackTimeline.isEmpty && playbackIndex > 0 }

    func addPlayer(team: TeamSide) {
        guard !isPlaying else { return }
        switch team {
        case .red:
            guard redNumbers.count < maxPerTeam else { return }
            let number = nextNumber(in: redNumbers)
            redNumbers.append(number)
            redNumbers.sort()
            board.red[number] = PercentPoint(x: 12, y: Double(12 + (redNumbers.count - 1) * 8))
        case .blue:
            guard blueNumbers.count < maxPerTeam else { return }
            let number = nextNumber(in: blueNumbers)
            blueNumbers.append(number)
            blueNumbers.sort()
            board.blue[number] = PercentPoint(x: 88, y: Double(12 + (blueNumbers.count - 1) * 8))
        }
    }

    func removePlayer(team: TeamSide) {
        guard !isPlaying else { return }
        switch team {
        case .red:
            guard let last = redNumbers.last else { return }
            redNumbers.removeLast()
            board.red.removeValue(forKey: last)
        case .blue:
            guard let last = blueNumbers.last else { return }
            blueNumbers.removeLast()
            board.blue.removeValue(forKey: last)
        }
    }

    func updateDisc(_ point: PercentPoint) {
        guard !isPlaying else { return }
        board.disc = point.clamped()
        currentNode?.hasMoved = true
    }

    func updatePlayer(team: TeamSide, number: Int, point: PercentPoint) {
        guard !isPlaying else { return }
        switch team {
        case .red:
            board.red[number] = point.clamped()
        case .blue:
            board.blue[number] = point.clamped()
        }
        currentNode?.hasMoved = true
    }

    func startRecordTapped() {
        if isRecording {
            stopRecording()
        } else if canPlay && !tacticSaved {
            pendingSavePrompt = true
            shouldStartRecordingAfterSave = true
        } else {
            startRecording()
        }
    }

    func confirmDiscardAndStartNewRecording() {
        pendingSavePrompt = false
        shouldStartRecordingAfterSave = false
        startRecording()
    }

    func requestSaveOnly() {
        pendingSavePrompt = true
        shouldStartRecordingAfterSave = false
    }

    func saveCurrentTactic(named name: String) {
        guard let tree = lastTacticTree else { return }

        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalName = trimmed.isEmpty ? "Untitled Tactic" : trimmed

        library.removeAll { $0.name == finalName }
        library.insert(SavedTactic(name: finalName, tree: tree.toPayload()), at: 0)
        library.sort { $0.savedAt > $1.savedAt }
        store.saveLibrary(library)

        currentTacticName = finalName
        tacticSaved = true
        branchHint = "Saved \(finalName)"
        pendingSavePrompt = false

        if shouldStartRecordingAfterSave {
            shouldStartRecordingAfterSave = false
            startRecording()
        }
    }

    func cancelSavePrompt() {
        pendingSavePrompt = false
        if shouldStartRecordingAfterSave {
            shouldStartRecordingAfterSave = false
            startRecording()
        }
    }

    func startRecording() {
        if redNumbers.isEmpty && blueNumbers.isEmpty {
            addPlayer(team: .red)
            addPlayer(team: .blue)
        }

        stopPlayback()
        lastTacticTree = nil
        playbackTimeline = []
        playbackIndex = 0
        playFinished = false
        tacticSaved = false
        currentTacticName = ""

        isRecording = true
        recordRoot = TacticNode()
        currentNode = recordRoot

        recordTimer?.invalidate()
        recordTimer = Timer.scheduledTimer(withTimeInterval: 0.04, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.tickRecord()
            }
        }

        tickRecord()
        updateBranchHint()
    }

    func stopRecording() {
        isRecording = false
        recordTimer?.invalidate()
        recordTimer = nil

        if let root = recordRoot {
            lastTacticTree = root.deepClone()
        }

        tacticSaved = false
        branchHint = canPlay ? "Recording stopped. Save or play the tactic." : ""
    }

    func addFork() {
        guard isRecording, !isPlaying, let node = currentNode else { return }
        guard !node.frames.isEmpty else {
            branchHint = "Move at least one token before creating a fork."
            return
        }

        node.forkIndex = node.frames.count - 1
        let branchID = node.nextBranchID
        node.nextBranchID += 1

        let child = TacticNode(parent: node)
        node.branches[branchID] = child
        currentNode = child

        tickRecord()
        updateBranchHint()
    }

    func endCurrentBranch() {
        guard
            isRecording,
            !isPlaying,
            let node = currentNode,
            let parent = node.parent,
            parent.forkIndex != nil
        else {
            branchHint = "No active branch to close."
            return
        }

        let forkHost = parent

        if isBranchFreshEmpty(node) {
            if let key = findBranchKey(host: forkHost, child: node) {
                forkHost.branches.removeValue(forKey: key)
            }

            if forkHost.branches.isEmpty {
                forkHost.forkIndex = nil
                forkHost.nextBranchID = 1
            }

            guard let upperFork = findNearestAncestorFork(from: forkHost.parent) else {
                branchHint = "Already at the top-level fork."
                return
            }

            let branchID = upperFork.nextBranchID
            upperFork.nextBranchID += 1
            let sibling = TacticNode(parent: upperFork)
            upperFork.branches[branchID] = sibling
            currentNode = sibling

            if let forkIndex = upperFork.forkIndex, upperFork.frames.indices.contains(forkIndex) {
                applyState(upperFork.frames[forkIndex])
            }

            tickRecord()
            updateBranchHint()
            return
        }

        let branchID = forkHost.nextBranchID
        forkHost.nextBranchID += 1
        let sibling = TacticNode(parent: forkHost)
        forkHost.branches[branchID] = sibling
        currentNode = sibling

        if let forkIndex = forkHost.forkIndex, forkHost.frames.indices.contains(forkIndex) {
            applyState(forkHost.frames[forkIndex])
        }

        tickRecord()
        updateBranchHint()
    }

    func loadTactic(_ tactic: SavedTactic) {
        stopPlayback()
        let tree = TacticNode.fromPayload(tactic.tree)
        lastTacticTree = tree
        currentTacticName = tactic.name
        tacticSaved = true

        if let first = tree.frames.first {
            applyState(first)
        }

        branchHint = "Loaded \(tactic.name)"
    }

    func deleteTactic(_ tactic: SavedTactic) {
        library.removeAll { $0.id == tactic.id }
        store.saveLibrary(library)
    }

    func exportDocument() -> ExportDocument? {
        guard let tree = lastTacticTree else { return nil }

        return ExportDocument(
            payload: TacticDocumentPayload(
                name: currentTacticName.isEmpty ? "Untitled Tactic" : currentTacticName,
                savedAt: Date().timeIntervalSince1970,
                tree: tree.toPayload()
            )
        )
    }

    func importDocument(_ document: ExportDocument) {
        guard document.payload.format == TacticDocumentPayload.format else {
            pendingImportError = "Import failed: format mismatch."
            return
        }

        let tree = TacticNode.fromPayload(document.payload.tree)
        guard !tree.frames.isEmpty else {
            pendingImportError = "Import failed: tactic is empty."
            return
        }

        lastTacticTree = tree
        currentTacticName = document.payload.name
        tacticSaved = true

        if let first = tree.frames.first {
            applyState(first)
        }

        branchHint = "Imported \(document.payload.name)"
    }

    func updateSpeed(_ value: Double) {
        playbackSpeed = min(2.5, max(0.25, value))
        store.saveSpeed(playbackSpeed)
    }

    func play(pathText: String, stepMode: Bool) {
        guard let tree = lastTacticTree else { return }
        stopPlayback()

        let digits = parsePath(pathText)
        var timeline: [BoardState] = []

        if !stepMode {
            switch buildTimeline(from: tree, path: digits) {
            case .failure(let error):
                branchHint = error
                return
            case .success(let frames):
                timeline = frames
            }
        }

        if let first = tree.frames.first {
            applyState(first)
        }

        isPlaying = true
        isPlaybackPaused = false
        playFinished = false
        branchHint = "Playing"
        playbackTimeline = []
        playbackIndex = 0

        playbackTask = Task { [weak self] in
            guard let self else { return }
            if stepMode {
                await self.playDepthFirst(node: tree, queuedPath: digits, forkCounter: 0)
            } else {
                await self.playTimeline(timeline)
            }
        }
    }

    func togglePause() {
        guard isPlaying else { return }
        isPlaybackPaused.toggle()
    }

    func stopPlayback() {
        playbackTask?.cancel()
        playbackTask = nil
        pendingBranchRequest = nil
        branchChoiceContinuation?.resume(returning: 1)
        branchChoiceContinuation = nil
        isPlaying = false
        isPlaybackPaused = false
        playFinished = false
    }

    func rewindOneFrame() {
        guard canRewind else { return }
        if isPlaying {
            isPlaybackPaused = true
        }
        playbackIndex -= 1
        applyState(playbackTimeline[playbackIndex])
    }

    func chooseBranch(_ option: Int) {
        pendingBranchRequest = nil
        branchChoiceContinuation?.resume(returning: option)
        branchChoiceContinuation = nil
    }

    private func tickRecord() {
        guard isRecording, !isPlaying, let node = currentNode else { return }
        node.frames.append(board)
    }

    private func applyState(_ state: BoardState) {
        board = state
        redNumbers = state.red.keys.sorted()
        blueNumbers = state.blue.keys.sorted()
    }

    private func updateBranchHint() {
        guard isRecording, let node = currentNode else {
            branchHint = ""
            return
        }

        if let parent = node.parent,
           parent.forkIndex != nil,
           let branchID = parent.branches.first(where: { $0.value === node })?.key {
            branchHint = "Recording branch \(branchID)"
        } else {
            branchHint = "Recording main path"
        }
    }

    private func nextNumber(in values: [Int]) -> Int {
        var candidate = 1
        while values.contains(candidate) {
            candidate += 1
        }
        return candidate
    }

    private func parsePath(_ text: String) -> [Int] {
        text
            .split(whereSeparator: { $0 == "." || $0.isWhitespace })
            .compactMap { Int($0) }
            .filter { $0 > 0 }
    }

    private func buildTimeline(from root: TacticNode, path: [Int]) -> Result<[BoardState], String> {
        guard !root.frames.isEmpty else {
            return .failure("Tactic is empty.")
        }

        var output: [BoardState] = []
        var node: TacticNode? = root
        var index = 0

        while let current = node {
            if current.forkIndex == nil {
                output.append(contentsOf: current.frames)
                if index < path.count {
                    return .failure("Path is too long for this tactic.")
                }
                return .success(output)
            }

            guard let forkIndex = current.forkIndex else { break }
            output.append(contentsOf: current.frames.prefix(forkIndex + 1))

            guard index < path.count else {
                return .failure("Path is incomplete. Add branch numbers for each fork.")
            }

            let choice = path[index]
            guard let next = current.branches[choice] else {
                return .failure("Branch \(choice) does not exist.")
            }

            node = next
            index += 1
        }

        return .failure("Path does not match the tactic tree.")
    }

    private func playTimeline(_ frames: [BoardState]) async {
        let cancelled = await animate(frames: frames)
        finishPlayback(cancelled: cancelled)
    }

    private func playDepthFirst(node: TacticNode, queuedPath: [Int], forkCounter: Int) async {
        var path = queuedPath
        let cancelled = await playDepthFirstRecursive(node: node, queuedPath: &path, forkCounter: forkCounter)
        finishPlayback(cancelled: cancelled)
    }

    private func playDepthFirstRecursive(node: TacticNode, queuedPath: inout [Int], forkCounter: Int) async -> Bool {
        if Task.isCancelled { return true }

        if let forkIndex = node.forkIndex {
            let head = Array(node.frames.prefix(forkIndex + 1))
            if await animate(frames: head) { return true }

            let keys = node.branches.keys.sorted()
            guard !keys.isEmpty else { return false }

            let choice: Int
            if !queuedPath.isEmpty {
                let candidate = queuedPath.removeFirst()
                choice = keys.contains(candidate) ? candidate : keys[0]
            } else {
                choice = await requestBranchChoice(forkNumber: forkCounter + 1, options: keys)
            }

            guard let next = node.branches[choice] else { return false }
            return await playDepthFirstRecursive(node: next, queuedPath: &queuedPath, forkCounter: forkCounter + 1)
        }

        return await animate(frames: node.frames)
    }

    private func requestBranchChoice(forkNumber: Int, options: [Int]) async -> Int {
        await withCheckedContinuation { continuation in
            branchChoiceContinuation = continuation
            pendingBranchRequest = PlaybackBranchRequest(forkNumber: forkNumber, options: options)
        }
    }

    private func animate(frames: [BoardState]) async -> Bool {
        guard let first = frames.first else { return false }
        appendPlaybackFrame(first)

        for frame in frames.dropFirst() {
            if await waitBeforeNextFrame() { return true }
            appendPlaybackFrame(frame)
        }

        return false
    }

    private func appendPlaybackFrame(_ frame: BoardState) {
        if playbackTimeline.isEmpty || playbackTimeline.last != frame {
            playbackTimeline.append(frame)
        }
        playbackIndex = playbackTimeline.count - 1
        applyState(frame)
    }

    private func waitBeforeNextFrame() async -> Bool {
        while isPlaybackPaused {
            if Task.isCancelled { return true }
            try? await Task.sleep(nanoseconds: 80_000_000)
        }

        if Task.isCancelled { return true }
        let delay = UInt64(Double(sampleNanoseconds) / playbackSpeed)
        try? await Task.sleep(nanoseconds: delay)
        if Task.isCancelled { return true }

        while isPlaybackPaused {
            if Task.isCancelled { return true }
            try? await Task.sleep(nanoseconds: 80_000_000)
        }

        return Task.isCancelled
    }

    private func finishPlayback(cancelled: Bool) {
        isPlaying = false
        isPlaybackPaused = false
        playbackTask = nil
        pendingBranchRequest = nil
        branchChoiceContinuation = nil

        if cancelled {
            playbackTimeline = []
            playbackIndex = 0
            playFinished = false
            branchHint = currentTacticName.isEmpty ? "Stopped" : "\(currentTacticName) stopped"
        } else {
            playFinished = true
            branchHint = currentTacticName.isEmpty
                ? "Playback finished. You can rewind."
                : "\(currentTacticName) finished. You can rewind."
        }
    }

    private func findNearestAncestorFork(from node: TacticNode?) -> TacticNode? {
        var current = node
        while let item = current {
            if item.forkIndex != nil {
                return item
            }
            current = item.parent
        }
        return nil
    }

    private func findBranchKey(host: TacticNode, child: TacticNode) -> Int? {
        host.branches.first(where: { $0.value === child })?.key
    }

    private func isBranchFreshEmpty(_ node: TacticNode) -> Bool {
        !node.frames.isEmpty && !node.hasMoved
    }
}
