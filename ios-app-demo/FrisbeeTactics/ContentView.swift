import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @EnvironmentObject private var viewModel: TacticsViewModel

    @State private var showingLibrary = false
    @State private var showingPlaybackSheet = false
    @State private var showingExporter = false
    @State private var showingImporter = false
    @State private var exportDocument: ExportDocument?
    @State private var saveName = ""
    @State private var pathText = ""
    @State private var stepMode = false

    var body: some View {
        NavigationStack {
            ZStack {
                LinearGradient(
                    colors: [Color(red: 0.95, green: 0.96, blue: 0.99), Color(red: 0.90, green: 0.94, blue: 0.98)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
                .ignoresSafeArea()

                ScrollView {
                    VStack(spacing: 18) {
                        headerCard
                        FieldBoardView()
                            .environmentObject(viewModel)
                        teamControls
                        recordControls
                        playbackControls
                        hintCard
                    }
                    .padding(20)
                    .padding(.bottom, 24)
                }
            }
            .navigationTitle("Frisbee Tactics")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button("Import") {
                        showingImporter = true
                    }
                    .disabled(!viewModel.canImport)

                    Button("Export") {
                        exportDocument = viewModel.exportDocument()
                        showingExporter = exportDocument != nil
                    }
                    .disabled(!viewModel.canExport)

                    Button("Library") {
                        showingLibrary = true
                    }
                }
            }
        }
        .sheet(isPresented: $showingLibrary) {
            LibrarySheet(showingPlaybackSheet: $showingPlaybackSheet)
                .environmentObject(viewModel)
        }
        .sheet(isPresented: $showingPlaybackSheet) {
            PlaybackSettingsSheet(pathText: $pathText, stepMode: $stepMode)
                .environmentObject(viewModel)
        }
        .sheet(isPresented: $viewModel.pendingSavePrompt) {
            SaveTacticSheet(
                name: $saveName,
                onSave: {
                    viewModel.saveCurrentTactic(named: saveName)
                    saveName = viewModel.currentTacticName
                },
                onDiscard: {
                    viewModel.confirmDiscardAndStartNewRecording()
                    saveName = ""
                },
                onCancel: {
                    viewModel.cancelSavePrompt()
                    saveName = viewModel.currentTacticName
                },
                showDiscard: viewModel.canPlay && !viewModel.tacticSaved
            )
        }
        .confirmationDialog(
            "Choose Branch",
            isPresented: Binding(
                get: { viewModel.pendingBranchRequest != nil },
                set: { if !$0 { viewModel.pendingBranchRequest = nil } }
            ),
            titleVisibility: .visible
        ) {
            ForEach(viewModel.pendingBranchRequest?.options ?? [], id: \.self) { option in
                Button("Branch \(option)") {
                    viewModel.chooseBranch(option)
                }
            }
        } message: {
            if let request = viewModel.pendingBranchRequest {
                Text("Fork \(request.forkNumber): choose which branch to play.")
            }
        }
        .alert(
            "Import Failed",
            isPresented: Binding(
                get: { viewModel.pendingImportError != nil },
                set: { if !$0 { viewModel.pendingImportError = nil } }
            )
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(viewModel.pendingImportError ?? "")
        }
        .fileExporter(
            isPresented: $showingExporter,
            document: exportDocument,
            contentType: .json,
            defaultFilename: viewModel.currentTacticName.isEmpty ? "frisbee-tactic" : viewModel.currentTacticName
        ) { _ in }
        .fileImporter(
            isPresented: $showingImporter,
            allowedContentTypes: [.json]
        ) { result in
            do {
                let url = try result.get()
                let data = try Data(contentsOf: url)
                let payload = try JSONDecoder().decode(TacticDocumentPayload.self, from: data)
                viewModel.importDocument(ExportDocument(payload: payload))
            } catch {
                viewModel.pendingImportError = error.localizedDescription
            }
        }
        .onAppear {
            saveName = viewModel.currentTacticName
        }
    }

    private var headerCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(viewModel.statusText)
                .font(.headline)
            HStack {
                Label(viewModel.isRecording ? "Recording" : "Ready", systemImage: viewModel.isRecording ? "record.circle.fill" : "circle")
                    .foregroundStyle(viewModel.isRecording ? .red : .secondary)
                Spacer()
                Text(viewModel.currentTacticName.isEmpty ? "Untitled Tactic" : viewModel.currentTacticName)
                    .foregroundStyle(.secondary)
            }
            .font(.subheadline)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private var teamControls: some View {
        HStack {
            teamControl(title: "Red", color: .red, onAdd: { viewModel.addPlayer(team: .red) }, onRemove: { viewModel.removePlayer(team: .red) })
            teamControl(title: "Blue", color: .blue, onAdd: { viewModel.addPlayer(team: .blue) }, onRemove: { viewModel.removePlayer(team: .blue) })
        }
    }

    private func teamControl(title: String, color: Color, onAdd: @escaping () -> Void, onRemove: @escaping () -> Void) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title)
                .font(.headline)
            HStack(spacing: 12) {
                Button(action: onAdd) {
                    Image(systemName: "plus")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(TeamButtonStyle(fill: color))

                Button(action: onRemove) {
                    Image(systemName: "minus")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(TeamButtonStyle(fill: color.opacity(0.16), foreground: color))
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .background(Color.white.opacity(0.72), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private var recordControls: some View {
        VStack(spacing: 12) {
            Button(action: {
                saveName = viewModel.currentTacticName
                viewModel.startRecordTapped()
            }) {
                Label(viewModel.isRecording ? "Stop Recording" : "Record", systemImage: viewModel.isRecording ? "stop.circle.fill" : "record.circle")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(PrimaryWideButtonStyle())

            HStack(spacing: 12) {
                Button("Add Fork") { viewModel.addFork() }
                    .buttonStyle(SecondaryWideButtonStyle())
                    .disabled(!viewModel.canFork)

                Button("End Branch") { viewModel.endCurrentBranch() }
                    .buttonStyle(SecondaryWideButtonStyle())
                    .disabled(!viewModel.canEndBranch)
            }

            Button("Save Tactic") {
                saveName = viewModel.currentTacticName
                viewModel.requestSaveOnly()
            }
            .buttonStyle(SecondaryWideButtonStyle())
            .disabled(!viewModel.canSave)
        }
    }

    private var playbackControls: some View {
        VStack(spacing: 12) {
            Button("Play") {
                pathText = ""
                stepMode = false
                showingPlaybackSheet = true
            }
            .buttonStyle(SecondaryWideButtonStyle())
            .disabled(!viewModel.canPlay || viewModel.isPlaying)

            HStack(spacing: 12) {
                Button(viewModel.isPlaybackPaused ? "Resume" : "Pause") {
                    viewModel.togglePause()
                }
                .buttonStyle(SecondaryWideButtonStyle())
                .disabled(!viewModel.isPlaying)

                Button("Rewind") {
                    viewModel.rewindOneFrame()
                }
                .buttonStyle(SecondaryWideButtonStyle())
                .disabled(!viewModel.canRewind)

                Button("Stop") {
                    viewModel.stopPlayback()
                }
                .buttonStyle(SecondaryWideButtonStyle())
                .disabled(!viewModel.isPlaying)
            }
        }
    }

    private var hintCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Status")
                .font(.headline)
            Text(viewModel.branchHint.isEmpty ? "Drag tokens on the field, record a tactic, then save, import, export, or play back branches." : viewModel.branchHint)
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.72), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

private struct SaveTacticSheet: View {
    @Binding var name: String
    let onSave: () -> Void
    let onDiscard: () -> Void
    let onCancel: () -> Void
    let showDiscard: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section("Tactic Name") {
                    TextField("Untitled Tactic", text: $name)
                }
                if showDiscard {
                    Section {
                        Button("Discard And Start New Recording", role: .destructive, action: onDiscard)
                    }
                }
            }
            .navigationTitle("Save Tactic")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", action: onCancel)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: onSave)
                }
            }
        }
        .presentationDetents([.medium])
    }
}

private struct PlaybackSettingsSheet: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var viewModel: TacticsViewModel
    @Binding var pathText: String
    @Binding var stepMode: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section("Branch Path") {
                    TextField("Example: 1.2.1", text: $pathText)
                    Text("Leave blank to choose branches interactively during playback. Fill it in to auto-play a fixed path.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                Section("Playback") {
                    Toggle("Choose Every Branch Manually", isOn: $stepMode)
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text("Speed")
                            Spacer()
                            Text("\(viewModel.playbackSpeed, specifier: "%.2f")x")
                                .foregroundStyle(.secondary)
                        }
                        Slider(
                            value: Binding(
                                get: { viewModel.playbackSpeed },
                                set: { viewModel.updateSpeed($0) }
                            ),
                            in: 0.25...2.5,
                            step: 0.05
                        )
                    }
                }
            }
            .navigationTitle("Play Settings")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Play") {
                        viewModel.play(pathText: pathText, stepMode: stepMode)
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

private struct LibrarySheet: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var viewModel: TacticsViewModel
    @Binding var showingPlaybackSheet: Bool

    var body: some View {
        NavigationStack {
            List {
                if viewModel.library.isEmpty {
                    Text("No saved tactics yet.")
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(viewModel.library) { tactic in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(tactic.name)
                                .font(.headline)
                            Text(tactic.savedAt.formatted(date: .abbreviated, time: .shortened))
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            HStack {
                                Button("Load And Play") {
                                    viewModel.loadTactic(tactic)
                                    dismiss()
                                    showingPlaybackSheet = true
                                }
                                Button("Delete", role: .destructive) {
                                    viewModel.deleteTactic(tactic)
                                }
                            }
                        }
                        .padding(.vertical, 6)
                    }
                }
            }
            .navigationTitle("Library")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
        }
    }
}

private struct TeamButtonStyle: ButtonStyle {
    var fill: Color
    var foreground: Color = .white

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.vertical, 12)
            .background(fill.opacity(configuration.isPressed ? 0.85 : 1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .foregroundStyle(foreground)
            .font(.headline)
    }
}

private struct PrimaryWideButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.vertical, 15)
            .frame(maxWidth: .infinity)
            .background(Color.accentColor.opacity(configuration.isPressed ? 0.82 : 1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .foregroundStyle(.white)
            .font(.headline)
    }
}

private struct SecondaryWideButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.vertical, 15)
            .frame(maxWidth: .infinity)
            .background(Color.white.opacity(configuration.isPressed ? 0.55 : 0.78), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .foregroundStyle(.primary)
            .font(.headline)
    }
}
