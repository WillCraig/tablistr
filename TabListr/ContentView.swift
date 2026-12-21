import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var extensionState: ExtensionState
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        ZStack {
            background

            VStack(spacing: 16) {
                hero
                StatusCard()
                StepsCard()
                footer
            }
            .padding(.horizontal, 28)
            .padding(.top, 34)
            .padding(.bottom, 20)
        }
        .frame(width: 520)
    }

    private var background: some View {
        ZStack {
            Color(nsColor: .windowBackgroundColor)

            LinearGradient(
                colors: [
                    Color.accentColor.opacity(colorScheme == .dark ? 0.18 : 0.12),
                    Color.accentColor.opacity(colorScheme == .dark ? 0.04 : 0.02),
                    Color.clear,
                ],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        .ignoresSafeArea()
    }

    private var hero: some View {
        VStack(spacing: 0) {
            Image("BrandMark")
                .resizable()
                .interpolation(.high)
                .frame(width: 88, height: 88)
                .accessibilityHidden(true)

            Text("TabListr")
                .font(.system(size: 30, weight: .bold, design: .rounded))
                .tracking(-0.4)
                .padding(.top, 4)

            Text("Copy every tab in your window in one click.")
                .font(.system(size: 14))
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.top, 5)
        }
    }

    private var footer: some View {
        HStack(spacing: 6) {
            Image(systemName: "lock.fill")
                .font(.system(size: 9.5, weight: .semibold))
            Text("Works offline. Your tabs never leave this Mac.")
            Spacer(minLength: 8)
            Text("v1.0")
                .foregroundStyle(.tertiary)
        }
        .font(.system(size: 11, weight: .medium))
        .foregroundStyle(.secondary)
        .padding(.horizontal, 4)
    }
}

private struct StatusCard: View {
    @EnvironmentObject private var extensionState: ExtensionState

    private let primaryButtonColor = Color(red: 0.008, green: 0.47, blue: 0.72)

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 12) {
                statusIcon

                VStack(alignment: .leading, spacing: 3) {
                    Text(extensionState.status.title)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(.primary)

                    Text(statusDetail)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)

                    if let errorDescription = extensionState.lastErrorDescription {
                        Text(errorDescription)
                            .font(.system(size: 10.5))
                            .foregroundStyle(.tertiary)
                            .fixedSize(horizontal: false, vertical: true)
                            .textSelection(.enabled)
                            .padding(.top, 2)
                    }
                }

                Spacer(minLength: 0)
            }

            settingsButton
        }
        .padding(16)
        .cardSurface()
    }

    private var statusDetail: String {
        guard extensionState.status == .disabled, !extensionState.canOpenExtensionSettings else {
            return extensionState.status.detail
        }

        if extensionState.safariLaunchedForSetup {
            return "Safari is opening. Choose Settings… (⌘,) › Extensions, turn on TabListr, then come back here."
        }

        return "Open Safari, then choose Settings… (⌘,) › Extensions and turn on TabListr. Come back here when you’re done."
    }

    private var settingsButtonTitle: String {
        if extensionState.isOpeningSettings {
            return "Opening Safari…"
        }
        return extensionState.canOpenExtensionSettings ? "Open Safari Settings" : "Open Safari"
    }

    private var tint: Color {
        switch extensionState.status {
        case .enabled:
            return Color(nsColor: .systemGreen)
        case .disabled:
            return .accentColor
        case .unavailable:
            return Color(nsColor: .systemOrange)
        case .checking:
            return .secondary
        }
    }

    private var statusIcon: some View {
        ZStack {
            Circle()
                .fill(tint.opacity(0.14))
                .frame(width: 38, height: 38)

            switch extensionState.status {
            case .checking:
                ProgressView()
                    .controlSize(.small)
            case .enabled:
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(tint)
            case .disabled:
                Image(systemName: "puzzlepiece.extension.fill")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(tint)
            case .unavailable:
                Image(systemName: "exclamationmark.triangle.fill")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(tint)
            }
        }
        .accessibilityHidden(true)
    }

    private var usesPrimaryButton: Bool {
        extensionState.status != .enabled
    }

    private var settingsButton: some View {
        Button {
            extensionState.openSafariSettings()
        } label: {
            HStack(spacing: 7) {
                if extensionState.isOpeningSettings {
                    ProgressView()
                        .controlSize(.small)
                        .tint(usesPrimaryButton ? Color.white : Color.primary)
                } else {
                    Image(systemName: "arrow.up.right.square")
                        .font(.system(size: 12, weight: .semibold))
                }

                Text(settingsButtonTitle)
                    .font(.system(size: 12.5, weight: .semibold))
            }
            .foregroundStyle(usesPrimaryButton ? Color.white : Color.primary)
            .padding(.horizontal, 14)
            .frame(height: 34)
            .background(
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(usesPrimaryButton ? primaryButtonColor : Color.primary.opacity(0.06))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .strokeBorder(
                        usesPrimaryButton ? Color.clear : Color.primary.opacity(0.10),
                        lineWidth: 1
                    )
            )
            .contentShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(extensionState.isOpeningSettings || extensionState.status == .checking)
        .opacity(extensionState.status == .checking ? 0.6 : 1)
        .accessibilityHint(
            extensionState.canOpenExtensionSettings
                ? "Opens Safari Settings with the TabListr extension selected."
                : "Opens Safari so you can turn on TabListr in Safari’s Extensions settings."
        )
    }
}

private struct StepsCard: View {
    private struct Step: Identifiable {
        let id: Int
        let title: String
        let detail: String
    }

    private static let steps = [
        Step(
            id: 1,
            title: "Open your tabs",
            detail: "Keep the tabs you want to copy in one Safari window."
        ),
        Step(
            id: 2,
            title: "Click TabListr",
            detail: "Click the TabListr button in Safari’s toolbar. If it’s hidden, pin it from the Extensions menu."
        ),
        Step(
            id: 3,
            title: "Copy the whole list",
            detail: "Pick URLs, titles + URLs, or Markdown, then click Copy."
        ),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("How it works")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(.primary)
                .padding(.bottom, 6)

            ForEach(Array(Self.steps.enumerated()), id: \.element.id) { index, step in
                if index > 0 {
                    Divider()
                        .opacity(0.55)
                        .padding(.leading, 36)
                }

                HStack(alignment: .top, spacing: 12) {
                    Text("\(step.id)")
                        .font(.system(size: 11.5, weight: .bold))
                        .foregroundStyle(Color.accentColor)
                        .frame(width: 24, height: 24)
                        .background(
                            Circle()
                                .fill(Color.accentColor.opacity(0.12))
                        )

                    VStack(alignment: .leading, spacing: 2) {
                        Text(step.title)
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(.primary)

                        Text(step.detail)
                            .font(.system(size: 11.5))
                            .foregroundStyle(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Spacer(minLength: 0)
                }
                .padding(.vertical, 9)
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 14)
        .padding(.bottom, 10)
        .cardSurface()
    }
}

private extension View {
    func cardSurface(cornerRadius: CGFloat = 16) -> some View {
        self
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(Color(nsColor: .controlBackgroundColor))
                    .shadow(color: .black.opacity(0.07), radius: 12, x: 0, y: 4)
            )
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.07), lineWidth: 1)
            )
    }
}
