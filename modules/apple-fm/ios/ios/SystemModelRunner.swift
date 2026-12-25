import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

public struct SystemModelMessage: Sendable {
  public let role: String
  public let content: String

  public init(role: String, content: String) {
    self.role = role
    self.content = content
  }
}

public struct SystemModelStatus: Sendable {
  /// available | device-not-eligible | not-enabled | model-not-ready | unsupported-os
  public let status: String
  /// core-advanced | core | other; nil before iOS 27, where the system does not say.
  public let variant: String?
  public let variantName: String?
  public let contextSize: Int?

  public init(status: String, variant: String? = nil, variantName: String? = nil, contextSize: Int? = nil) {
    self.status = status
    self.variant = variant
    self.variantName = variantName
    self.contextSize = contextSize
  }
}

public struct SystemModelFailure: Error, Sendable {
  public let code: String
  public let message: String

  public init(code: String, message: String) {
    self.code = code
    self.message = message
  }
}

/// The on-device Apple Foundation Model. The system picks the variant for the
/// device (AFM 3 Core Advanced on the newest hardware); an app cannot choose it.
public enum SystemModelRunner {
  public static func status() -> SystemModelStatus {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      let model = SystemLanguageModel.default
      switch model.availability {
      case .available:
        var variant: String?
        var variantName: String?
        if #available(iOS 27.0, macOS 27.0, *) {
          let current = model.variant
          variantName = current.displayName
          variant = current == .coreAdvanced3 ? "core-advanced" : current == .core3 ? "core" : "other"
        }
        return SystemModelStatus(
          status: "available",
          variant: variant,
          variantName: variantName,
          contextSize: model.contextSize
        )
      case .unavailable(let reason):
        switch reason {
        case .deviceNotEligible: return SystemModelStatus(status: "device-not-eligible")
        case .appleIntelligenceNotEnabled: return SystemModelStatus(status: "not-enabled")
        case .modelNotReady: return SystemModelStatus(status: "model-not-ready")
        @unknown default: return SystemModelStatus(status: "model-not-ready")
        }
      }
    }
    #endif
    return SystemModelStatus(status: "unsupported-os")
  }

  /// Streams reply text as deltas. The last non-system message is the prompt;
  /// earlier turns are replayed as the session transcript.
  public static func stream(
    messages: [SystemModelMessage],
    temperature: Double?,
    maxTokens: Int?
  ) -> AsyncThrowingStream<String, Error> {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, macOS 26.0, *) {
      return makeStream(messages: messages, temperature: temperature, maxTokens: maxTokens)
    }
    #endif
    return AsyncThrowingStream { continuation in
      continuation.finish(throwing: SystemModelFailure(
        code: "unsupported",
        message: "Apple's on-device model needs iOS 26 or later."
      ))
    }
  }

  #if canImport(FoundationModels)
  @available(iOS 26.0, macOS 26.0, *)
  private static func makeStream(
    messages: [SystemModelMessage],
    temperature: Double?,
    maxTokens: Int?
  ) -> AsyncThrowingStream<String, Error> {
    AsyncThrowingStream { continuation in
      let task = Task {
        do {
          let system = messages.filter { $0.role == "system" }.map(\.content).joined(separator: "\n\n")
          let turns = messages.filter { $0.role != "system" }
          guard let prompt = turns.last, prompt.role == "user" else {
            throw SystemModelFailure(code: "malformed", message: "The request has no user message to answer.")
          }
          var entries: [Transcript.Entry] = []
          if !system.isEmpty {
            entries.append(.instructions(Transcript.Instructions(
              segments: [.text(Transcript.TextSegment(content: system))],
              toolDefinitions: []
            )))
          }
          for turn in turns.dropLast() {
            let segments: [Transcript.Segment] = [.text(Transcript.TextSegment(content: turn.content))]
            if turn.role == "assistant" {
              entries.append(.response(Transcript.Response(assetIDs: [], segments: segments)))
            } else {
              entries.append(.prompt(Transcript.Prompt(segments: segments, options: GenerationOptions(), responseFormat: nil)))
            }
          }
          let session = LanguageModelSession(
            model: SystemLanguageModel.default,
            tools: [],
            transcript: Transcript(entries: entries)
          )
          let options = GenerationOptions(
            samplingMode: nil,
            temperature: temperature,
            maximumResponseTokens: maxTokens
          )
          var sent = ""
          for try await snapshot in session.streamResponse(to: prompt.content, options: options) {
            try Task.checkCancellation()
            // Snapshots carry the whole reply so far; forward only what is new.
            let text = snapshot.content
            if text.count > sent.count, text.hasPrefix(sent) {
              continuation.yield(String(text.dropFirst(sent.count)))
              sent = text
            }
          }
          continuation.finish()
        } catch is CancellationError {
          continuation.finish(throwing: CancellationError())
        } catch let failure as SystemModelFailure {
          continuation.finish(throwing: failure)
        } catch {
          continuation.finish(throwing: describe(error))
        }
      }
      continuation.onTermination = { _ in task.cancel() }
    }
  }

  @available(iOS 26.0, macOS 26.0, *)
  private static func describe(_ error: Error) -> SystemModelFailure {
    if #available(iOS 27.0, macOS 27.0, *), let modelError = error as? LanguageModelError {
      switch modelError {
      case .contextSizeExceeded:
        return SystemModelFailure(code: "context-full", message: "This conversation is longer than Apple's model can read at once. Start a new chat or shorten the message.")
      case .rateLimited:
        return SystemModelFailure(code: "quota", message: "Apple's model is limiting requests right now. Try again in a moment.")
      case .guardrailViolation, .refusal:
        return SystemModelFailure(code: "unsupported", message: "Apple's model declined to answer this request.")
      case .unsupportedLanguageOrLocale:
        return SystemModelFailure(code: "unsupported", message: "Apple's model does not support this language.")
      case .timeout:
        return SystemModelFailure(code: "timeout", message: "Apple's model took too long to answer. Try again.")
      default:
        return SystemModelFailure(code: "host-stopped", message: modelError.localizedDescription)
      }
    }
    if let generation = error as? LanguageModelSession.GenerationError {
      switch generation {
      case .exceededContextWindowSize:
        return SystemModelFailure(code: "context-full", message: "This conversation is longer than Apple's model can read at once. Start a new chat or shorten the message.")
      case .assetsUnavailable:
        return SystemModelFailure(code: "missing-model", message: "Apple's model is not downloaded yet. Check Apple Intelligence in Settings and try again later.")
      case .guardrailViolation, .refusal:
        return SystemModelFailure(code: "unsupported", message: "Apple's model declined to answer this request.")
      case .unsupportedLanguageOrLocale:
        return SystemModelFailure(code: "unsupported", message: "Apple's model does not support this language.")
      case .rateLimited:
        return SystemModelFailure(code: "quota", message: "Apple's model is limiting requests right now. Try again in a moment.")
      case .concurrentRequests:
        return SystemModelFailure(code: "host-stopped", message: "Apple's model is still answering another request. Try again when it finishes.")
      default:
        return SystemModelFailure(code: "host-stopped", message: generation.localizedDescription)
      }
    }
    return SystemModelFailure(code: "host-stopped", message: error.localizedDescription)
  }
  #endif
}
