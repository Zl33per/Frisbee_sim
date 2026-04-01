import Foundation

final class TacticsStore {
    private let storageKey = "frisbee_tactics_ios_v1"
    private let speedKey = "frisbee_playback_speed_ios_v1"
    private let defaults = UserDefaults.standard

    func loadLibrary() -> [SavedTactic] {
        guard let data = defaults.data(forKey: storageKey) else { return [] }
        return (try? JSONDecoder().decode([SavedTactic].self, from: data)) ?? []
    }

    func saveLibrary(_ items: [SavedTactic]) {
        guard let data = try? JSONEncoder().encode(items) else { return }
        defaults.set(data, forKey: storageKey)
    }

    func loadSpeed() -> Double {
        let value = defaults.double(forKey: speedKey)
        return value == 0 ? 1 : min(2.5, max(0.25, value))
    }

    func saveSpeed(_ value: Double) {
        defaults.set(value, forKey: speedKey)
    }
}
