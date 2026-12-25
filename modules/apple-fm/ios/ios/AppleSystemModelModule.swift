import ExpoModulesCore
import Foundation

public final class AppleSystemModelModule: Module {
  private var runs: [String: Task<Void, Never>] = [:]
  private let lock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("AppleSystemModel")

    Events("onChunk", "onEnd", "onFail")

    AsyncFunction("availability") { () -> [String: Any] in
      let status = SystemModelRunner.status()
      var result: [String: Any] = ["status": status.status]
      if let variant = status.variant { result["variant"] = variant }
      if let variantName = status.variantName { result["variantName"] = variantName }
      if let contextSize = status.contextSize { result["contextSize"] = contextSize }
      return result
    }

    Function("start") { (runId: String, messages: [[String: String]], options: [String: Double]) in
      let turns = messages.map {
        SystemModelMessage(role: $0["role"] ?? "user", content: $0["content"] ?? "")
      }
      let stream = SystemModelRunner.stream(
        messages: turns,
        temperature: options["temperature"],
        maxTokens: options["maxTokens"].map { Int($0) }
      )
      let task = Task {
        do {
          for try await text in stream {
            self.sendEvent("onChunk", ["runId": runId, "text": text])
          }
          self.sendEvent("onEnd", ["runId": runId])
        } catch is CancellationError {
          self.sendEvent("onEnd", ["runId": runId, "canceled": true])
        } catch let failure as SystemModelFailure {
          self.sendEvent("onFail", ["runId": runId, "code": failure.code, "message": failure.message])
        } catch {
          self.sendEvent("onFail", ["runId": runId, "code": "host-stopped", "message": error.localizedDescription])
        }
        self.forget(runId)
      }
      self.lock.withLock { self.runs[runId] = task }
    }

    Function("cancel") { (runId: String) in
      self.lock.withLock { self.runs[runId] }?.cancel()
    }

    OnDestroy {
      let active = self.lock.withLock { () -> [Task<Void, Never>] in
        let tasks = Array(self.runs.values)
        self.runs.removeAll()
        return tasks
      }
      active.forEach { $0.cancel() }
    }
  }

  private func forget(_ runId: String) {
    lock.withLock { runs[runId] = nil }
  }
}
