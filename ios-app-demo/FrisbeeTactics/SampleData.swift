import Foundation

enum SampleData {
    static func makeSavedTactics() -> [SavedTactic] {
        [verticalStack(), breakSideContinuation()]
    }

    private static func verticalStack() -> SavedTactic {
        let frame0 = BoardState(
            disc: .init(x: 24, y: 50),
            red: [1: .init(x: 20, y: 24), 2: .init(x: 20, y: 50), 3: .init(x: 20, y: 76)],
            blue: [1: .init(x: 78, y: 24), 2: .init(x: 78, y: 50), 3: .init(x: 78, y: 76)]
        )
        let frame1 = BoardState(
            disc: .init(x: 32, y: 50),
            red: [1: .init(x: 28, y: 28), 2: .init(x: 34, y: 50), 3: .init(x: 28, y: 72)],
            blue: [1: .init(x: 70, y: 30), 2: .init(x: 70, y: 50), 3: .init(x: 70, y: 70)]
        )
        let frame2 = BoardState(
            disc: .init(x: 44, y: 50),
            red: [1: .init(x: 38, y: 34), 2: .init(x: 46, y: 50), 3: .init(x: 38, y: 66)],
            blue: [1: .init(x: 64, y: 34), 2: .init(x: 64, y: 50), 3: .init(x: 64, y: 66)]
        )

        let root = TacticNodePayload(
            frames: [frame0, frame1, frame2],
            forkIndex: nil,
            nextBranchID: 1,
            branches: [:]
        )

        return SavedTactic(name: "Vertical Stack", savedAt: .now, tree: root)
    }

    private static func breakSideContinuation() -> SavedTactic {
        let start = BoardState(
            disc: .init(x: 30, y: 52),
            red: [1: .init(x: 18, y: 22), 2: .init(x: 22, y: 48), 3: .init(x: 18, y: 78)],
            blue: [1: .init(x: 76, y: 22), 2: .init(x: 76, y: 48), 3: .init(x: 76, y: 78)]
        )
        let setup = BoardState(
            disc: .init(x: 40, y: 50),
            red: [1: .init(x: 32, y: 24), 2: .init(x: 34, y: 48), 3: .init(x: 30, y: 74)],
            blue: [1: .init(x: 68, y: 26), 2: .init(x: 66, y: 50), 3: .init(x: 68, y: 74)]
        )
        let forkMoment = BoardState(
            disc: .init(x: 50, y: 50),
            red: [1: .init(x: 42, y: 26), 2: .init(x: 46, y: 50), 3: .init(x: 40, y: 70)],
            blue: [1: .init(x: 60, y: 28), 2: .init(x: 60, y: 50), 3: .init(x: 60, y: 72)]
        )

        let aroundBack1 = BoardState(
            disc: .init(x: 58, y: 40),
            red: [1: .init(x: 54, y: 24), 2: .init(x: 54, y: 44), 3: .init(x: 46, y: 70)],
            blue: [1: .init(x: 62, y: 24), 2: .init(x: 62, y: 48), 3: .init(x: 62, y: 74)]
        )
        let aroundBack2 = BoardState(
            disc: .init(x: 70, y: 32),
            red: [1: .init(x: 66, y: 22), 2: .init(x: 64, y: 40), 3: .init(x: 54, y: 68)],
            blue: [1: .init(x: 72, y: 22), 2: .init(x: 70, y: 46), 3: .init(x: 70, y: 72)]
        )

        let continueMiddle1 = BoardState(
            disc: .init(x: 60, y: 52),
            red: [1: .init(x: 50, y: 30), 2: .init(x: 58, y: 50), 3: .init(x: 50, y: 72)],
            blue: [1: .init(x: 66, y: 30), 2: .init(x: 66, y: 52), 3: .init(x: 66, y: 74)]
        )
        let continueMiddle2 = BoardState(
            disc: .init(x: 74, y: 54),
            red: [1: .init(x: 64, y: 34), 2: .init(x: 70, y: 54), 3: .init(x: 60, y: 74)],
            blue: [1: .init(x: 78, y: 34), 2: .init(x: 78, y: 54), 3: .init(x: 78, y: 76)]
        )

        let branch1 = TacticNodePayload(
            frames: [forkMoment, aroundBack1, aroundBack2],
            forkIndex: nil,
            nextBranchID: 1,
            branches: [:]
        )

        let branch2 = TacticNodePayload(
            frames: [forkMoment, continueMiddle1, continueMiddle2],
            forkIndex: nil,
            nextBranchID: 1,
            branches: [:]
        )

        let root = TacticNodePayload(
            frames: [start, setup, forkMoment],
            forkIndex: 2,
            nextBranchID: 3,
            branches: ["1": branch1, "2": branch2]
        )

        return SavedTactic(name: "Break Side Continuation", savedAt: .now.addingTimeInterval(-120), tree: root)
    }
}
