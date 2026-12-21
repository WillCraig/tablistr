import AppKit
import Combine
import Foundation
import OSLog
import SafariServices

enum ExtensionStatus: Equatable {
    case checking
    case enabled
    case disabled
    case unavailable

    var title: String {
        switch self {
        case .checking:
            return "Checking Safari…"
        case .enabled:
            return "TabListr is on in Safari"
        case .disabled:
            return "One quick step"
        case .unavailable:
            return "Couldn’t check Safari"
        }
    }

    var detail: String {
        switch self {
        case .checking:
            return "Checking whether TabListr is turned on in Safari."
        case .enabled:
            return "You’re all set. Click the TabListr button in Safari’s toolbar to copy the tabs in the current window."
        case .disabled:
            return "Turn on TabListr in Safari Settings, then come back here. This window updates automatically."
        case .unavailable:
            return "Open Safari Settings and make sure TabListr is turned on and allowed to read tabs."
        }
    }
}

private enum ExtensionStateError: LocalizedError {
    case missingState

    var errorDescription: String? {
        "Safari did not return the extension’s status."
    }
}

@MainActor
final class ExtensionState: ObservableObject {
    static let bundleIdentifier = "com.willcraig.tablistr.Extension"

    private static let logger = Logger(subsystem: "com.willcraig.tablistr", category: "ExtensionState")

    @Published private(set) var status: ExtensionStatus = .checking
    @Published private(set) var isOpeningSettings = false
    @Published private(set) var lastErrorDescription: String?

    /// False when Safari has not discovered the extension yet, so the system
    /// deep link cannot select TabListr in Safari Settings. In that case the
    /// app opens Safari and guides the user to Safari › Settings › Extensions.
    @Published private(set) var canOpenExtensionSettings = true
    @Published private(set) var safariLaunchedForSetup = false

    private var refreshGeneration = 0

    func refresh() async {
        refreshGeneration += 1
        let generation = refreshGeneration
        let identifier = Self.bundleIdentifier

        do {
            let state = try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<SFSafariExtensionState, Error>) in
                SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: identifier) { state, error in
                    if let state {
                        continuation.resume(returning: state)
                    } else {
                        continuation.resume(throwing: error ?? ExtensionStateError.missingState)
                    }
                }
            }

            guard generation == refreshGeneration else { return }
            canOpenExtensionSettings = true
            safariLaunchedForSetup = false
            status = state.isEnabled ? .enabled : .disabled
            lastErrorDescription = nil
            Self.logger.info("Safari extension state refreshed: enabled=\(state.isEnabled, privacy: .public)")
        } catch {
            guard generation == refreshGeneration else { return }

            if Self.isExtensionNotDiscovered(error) {
                // Safari returns this until it has indexed the containing app and
                // its extension. Treat it as "not on yet" and keep setup moving.
                canOpenExtensionSettings = false
                status = .disabled
                lastErrorDescription = nil
                Self.logger.info("Safari has not discovered TabListr yet; showing manual setup guidance.")
            } else {
                status = .unavailable
                lastErrorDescription = error.localizedDescription
                Self.logger.error("Could not read Safari extension state: \(error.localizedDescription, privacy: .public)")
            }
        }
    }

    func openSafariSettings() {
        guard !isOpeningSettings else { return }
        isOpeningSettings = true

        guard canOpenExtensionSettings else {
            openSafariForSetup()
            return
        }

        SFSafariApplication.showPreferencesForExtension(withIdentifier: Self.bundleIdentifier) { [weak self] error in
            Task { @MainActor [weak self] in
                guard let self else { return }

                if let error {
                    Self.logger.info("Safari Settings deep link unavailable (\(error.localizedDescription, privacy: .public)); opening Safari instead.")
                    self.openSafariForSetup()
                } else {
                    self.isOpeningSettings = false
                    self.safariLaunchedForSetup = false
                }
            }
        }
    }

    private func openSafariForSetup() {
        canOpenExtensionSettings = false
        safariLaunchedForSetup = true
        status = .disabled
        lastErrorDescription = nil

        guard let safariURL = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.apple.Safari") else {
            isOpeningSettings = false
            lastErrorDescription = "Safari.app could not be found."
            Self.logger.error("Safari.app could not be located.")
            return
        }

        let configuration = NSWorkspace.OpenConfiguration()
        NSWorkspace.shared.openApplication(at: safariURL, configuration: configuration) { [weak self] _, error in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.isOpeningSettings = false

                if let error {
                    self.canOpenExtensionSettings = true
                    self.safariLaunchedForSetup = false
                    self.status = .unavailable
                    self.lastErrorDescription = error.localizedDescription
                    Self.logger.error("Could not open Safari: \(error.localizedDescription, privacy: .public)")
                }
            }
        }
    }

    private static func isExtensionNotDiscovered(_ error: Error) -> Bool {
        let nsError = error as NSError
        return nsError.domain == "SFErrorDomain" && nsError.code == 1
    }
}
