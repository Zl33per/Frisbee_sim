import SwiftUI

struct FieldBoardView: View {
    @EnvironmentObject private var viewModel: TacticsViewModel

    var body: some View {
        GeometryReader { geometry in
            ZStack {
                RoundedRectangle(cornerRadius: 28, style: .continuous)
                    .fill(
                        LinearGradient(
                            colors: [Color(red: 0.21, green: 0.78, blue: 0.41), Color(red: 0.13, green: 0.54, blue: 0.26)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )

                Rectangle()
                    .fill(.white.opacity(0.36))
                    .frame(width: 2)
                    .padding(.vertical, geometry.size.height * 0.08)

                endZone(alignment: .leading, size: geometry.size)
                endZone(alignment: .trailing, size: geometry.size)

                ForEach(viewModel.redNumbers, id: \.self) { number in
                    if let point = viewModel.board.red[number] {
                        DraggableToken(
                            label: "\(number)",
                            fill: .red,
                            position: point,
                            size: geometry.size,
                            disabled: viewModel.isPlaying
                        ) { newPoint in
                            viewModel.updatePlayer(team: .red, number: number, point: newPoint)
                        }
                    }
                }

                ForEach(viewModel.blueNumbers, id: \.self) { number in
                    if let point = viewModel.board.blue[number] {
                        DraggableToken(
                            label: "\(number)",
                            fill: .blue,
                            position: point,
                            size: geometry.size,
                            disabled: viewModel.isPlaying
                        ) { newPoint in
                            viewModel.updatePlayer(team: .blue, number: number, point: newPoint)
                        }
                    }
                }

                DraggableToken(
                    label: "",
                    fill: .white,
                    position: viewModel.board.disc,
                    size: geometry.size,
                    disabled: viewModel.isPlaying,
                    stroke: Color.black.opacity(0.08),
                    shadow: 0.24,
                    content: {
                        Image(systemName: "circle.dotted.circle")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(.orange, .green)
                    }
                ) { newPoint in
                    viewModel.updateDisc(newPoint)
                }
            }
            .padding(10)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 34, style: .continuous))
        }
        .aspectRatio(4 / 3, contentMode: .fit)
    }

    private func endZone(alignment: HorizontalAlignment, size: CGSize) -> some View {
        RoundedRectangle(cornerRadius: 10, style: .continuous)
            .strokeBorder(style: StrokeStyle(lineWidth: 2, dash: [8, 6]))
            .foregroundStyle(.white.opacity(0.3))
            .frame(width: size.width * 0.12, height: size.height * 0.8)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: Alignment(horizontal: alignment, vertical: .center))
            .padding(.horizontal, size.width * 0.03)
    }
}

private struct DraggableToken<Content: View>: View {
    let label: String
    let fill: Color
    let position: PercentPoint
    let size: CGSize
    let disabled: Bool
    var stroke: Color = .white.opacity(0.95)
    var shadow: Double = 0.18
    @ViewBuilder var content: () -> Content
    let onMove: (PercentPoint) -> Void

    init(
        label: String,
        fill: Color,
        position: PercentPoint,
        size: CGSize,
        disabled: Bool,
        stroke: Color = .white.opacity(0.95),
        shadow: Double = 0.18,
        @ViewBuilder content: @escaping () -> Content = { EmptyView() },
        onMove: @escaping (PercentPoint) -> Void
    ) {
        self.label = label
        self.fill = fill
        self.position = position
        self.size = size
        self.disabled = disabled
        self.stroke = stroke
        self.shadow = shadow
        self.content = content
        self.onMove = onMove
    }

    var body: some View {
        let point = CGPoint(x: size.width * position.x / 100, y: size.height * position.y / 100)

        ZStack {
            Circle().fill(fill)
            Circle().stroke(stroke, lineWidth: 2)
            if label.isEmpty {
                content()
            } else {
                Text(label)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.white)
            }
        }
        .frame(width: 44, height: 44)
        .shadow(color: .black.opacity(shadow), radius: 10, y: 4)
        .position(point)
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { value in
                    guard !disabled else { return }
                    let next = PercentPoint(
                        x: value.location.x / size.width * 100,
                        y: value.location.y / size.height * 100
                    ).clamped()
                    onMove(next)
                }
        )
    }
}
