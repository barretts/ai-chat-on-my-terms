import XCTest

// Test-only driver. Existing phone conversations are never returned to the host.
final class CaptureUITests: XCTestCase {
    func testCaptureSession() throws {
        continueAfterFailure = false
        executionTimeAllowance = 7200
        var app = XCUIApplication(bundleIdentifier: "app.locallab.mobile")
        if ProcessInfo.processInfo.environment["LOCALLAB_QA_COLD_LAUNCH"] == "1" { app.launch() } else { app.activate() }
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let commandURL = documents.appendingPathComponent("command.json")
        let responseURL = documents.appendingPathComponent("response.json")
        let marker = "QA-20261114-build34"
        var syntheticMain = false
        var previous = (try? Data(contentsOf: commandURL))
            .flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: String] }?["id"] ?? ""
        func element(_ label: String) -> XCUIElement {
            app.descendants(matching: .any)
                .matching(NSPredicate(format: "identifier == %@ OR label == %@", label, label)).firstMatch
        }
        func emptyChat() -> Bool {
            app.staticTexts.matching(NSPredicate(format: "label IN %@", [
                "Where should we start?", "Make room for a good idea.",
            ])).firstMatch.exists
        }
        func transcript() -> XCUIElement { element("chat-transcript-scroll") }
        func markerPresent() -> Bool {
            transcript().exists && transcript().staticTexts
                .matching(NSPredicate(format: "label CONTAINS %@", marker)).firstMatch.exists
        }
        let controls = [
            "Start a new chat", "Open chat menu", "Close chat menu", "Models", "Settings",
            "Browse offline models", "Open models", "Back to chat", "Open chat", "Return to conversation",
            "Continue without a model", "Show other phone models", "Other phone models", "On this phone",
            "Return to chat with selected phone model", "Open-source licenses", "Reset data-sharing permissions",
            "Use Qwen3.5 0.8B Q4_K_M for offline chat", "Download Qwen3.5 0.8B Q4_K_M",
            "Send message", "Stop response", "Hide keyboard", "Dismiss error",
            "Open source notices", "Reset sharing permissions",
        ]
        func report() -> String {
            let available = controls.filter { element($0).exists }
            var text = "Available task controls: \(available.joined(separator: " | "))\n"
            text += "Hittable task controls: \(available.filter { element($0).isHittable }.joined(separator: " | "))\n"
            text += "Keyboard present: \(app.keyboards.count > 0)\n"
            text += "Synthetic transcript visible: \(markerPresent())\n"
            guard syntheticMain && (emptyChat() || markerPresent()) else {
                return text + "Conversation content withheld until a fresh synthetic QA chat is established."
            }
            if transcript().exists { text += transcript().debugDescription + "\n" }
            let input = element("advanced-composer-input")
            if input.exists {
                let value = input.value as? String ?? ""
                text += "Composer contains QA marker: \(value.contains(marker)); empty: \(value.isEmpty)\n"
            }
            return text
        }
        print("CAPTURE_DOCUMENTS=\(documents.path)")
        let deadline = Date().addingTimeInterval(7200)
        while Date() < deadline {
            guard let data = try? Data(contentsOf: commandURL),
                  let command = try? JSONSerialization.jsonObject(with: data) as? [String: String],
                  let id = command["id"], id != previous else {
                Thread.sleep(forTimeInterval: 0.25)
                continue
            }
            previous = id
            let action = command["action"] ?? "tree"
            let label = command["label"] ?? ""
            var result = "ok"
            switch action {
            case "newQAChat":
                syntheticMain = false
                let button = element("Start a new chat")
                if button.waitForExistence(timeout: 5) && button.isHittable {
                    button.tap()
                    let until = Date().addingTimeInterval(8)
                    while Date() < until && !emptyChat() { Thread.sleep(forTimeInterval: 0.25) }
                    syntheticMain = emptyChat()
                    if !syntheticMain { result = "Fresh empty QA chat was not confirmed" }
                } else { result = "New chat control unavailable; private UI remains withheld" }
            case "tap":
                let target = element(label)
                if !["advanced-composer-input", "Send message", "Stop response", "Hide keyboard", "Dismiss error"].contains(label) {
                    syntheticMain = false
                }
                if target.waitForExistence(timeout: 5) && target.isHittable { target.tap() }
                else { result = "Task control unavailable: \(label)" }
            case "swipeUp": syntheticMain = false; app.swipeUp()
            case "swipeDown": syntheticMain = false; app.swipeDown()
            case "type":
                guard syntheticMain else { result = "Typing requires a fresh QA chat"; break }
                app.typeText(command["text"] ?? "")
            case "relaunch":
                app.terminate()
                app.launch()
                syntheticMain = markerPresent()
            case "screenshot":
                guard syntheticMain && (emptyChat() || markerPresent()) else {
                    result = "Screenshot withheld outside the synthetic chat"; break
                }
                try app.screenshot().pngRepresentation.write(to: documents.appendingPathComponent("capture.png"))
            case "tree", "stop": break
            default: result = "Unsupported safe QA command"
            }
            Thread.sleep(forTimeInterval: 1)
            let response = ["id": id, "result": result, "tree": report()]
            try JSONSerialization.data(withJSONObject: response).write(to: responseURL, options: .atomic)
            if action == "stop" { return }
        }
    }
}
