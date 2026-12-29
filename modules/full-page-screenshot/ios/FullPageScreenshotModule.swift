import ExpoModulesCore

/// The app needs nothing from JavaScript for a full page screenshot. The event only lets lists draw more of their rows for it
/// (src/services/fullPage.ts), so an update over the air and this build can be of different ages.
public final class FullPageScreenshotModule: Module {
  private var service: FullPageService?

  public func definition() -> ModuleDefinition {
    Name("FullPageScreenshot")

    Events("onCapture")

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        self?.service = FullPageService(onCapture: { [weak self] capturing in
          self?.sendEvent("onCapture", ["capturing": capturing])
        })
      }
    }

    OnDestroy {
      DispatchQueue.main.async { [weak self] in
        self?.service = nil
      }
    }
  }
}
