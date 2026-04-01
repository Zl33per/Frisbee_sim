# Frisbee Tactics iOS

This directory now includes a complete Xcode project for the iOS version of the web tactic board.

Main entry points:
- `FrisbeeTactics.xcodeproj`
- `FrisbeeTactics/FrisbeeTacticsApp.swift`
- `FrisbeeTactics/ContentView.swift`
- `FrisbeeTactics/TacticsViewModel.swift`

Implemented features:
- Drag red team, blue team, and disc tokens
- Record tactic movement frames
- Create forks and end branches
- Save tactics into a local library
- Import and export JSON tactic files
- Play back a fixed branch path
- Pause, stop, and rewind playback
- Interactive branch choice during playback

Open and run:
1. Open `ios-app/FrisbeeTactics.xcodeproj` in Xcode
2. Set your own Apple Development Team in Signing & Capabilities if needed
3. Run on Simulator or device

Notes:
- The bundle identifier is currently `com.example.FrisbeeTactics`
- The minimum deployment target is iOS 17.0
- This environment does not have Xcode or `swiftc`, so final build verification still needs to be done on your Mac
