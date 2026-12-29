import UIKit
import WebKit

/// Answers iOS when it asks for the "Full Page" of a screenshot (LYR-628): the page scrolling on the screen, as one tall PDF page.
/// The page is drawn from its layers where it is. Nothing is scrolled or resized for it, as the app would take that for reading.
@MainActor
final class FullPageService: NSObject, UIScreenshotServiceDelegate {
  /// The tallest page the PDF format allows
  private static let tallest: CGFloat = 14_400
  /// Room kept over the first thing drawn and under the last
  private static let margin: CGFloat = 16
  /// Rows missing at an end by less than this aren't waited for
  private static let nearEnough: CGFloat = 200
  /// How often to look whether the lists have drawn their rows, and when to stop waiting
  private static let lookEvery: TimeInterval = 0.1
  private static let looksAtMost = 30
  private static let looksWithoutChange = 8

  private let onCapture: (Bool) -> Void
  private var capturesRunning = 0
  /// What React Native draws a plain View with
  private let plainView: AnyClass? = NSClassFromString("RCTViewComponentView")

  init(onCapture: @escaping (Bool) -> Void) {
    self.onCapture = onCapture
    super.init()
    attach()
    // The window's scene may not be there yet, or be another one later
    NotificationCenter.default.addObserver(self, selector: #selector(attach), name: UIApplication.didBecomeActiveNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(attach), name: UIScene.didActivateNotification, object: nil)
  }

  @objc private func attach() {
    for scene in UIApplication.shared.connectedScenes {
      (scene as? UIWindowScene)?.screenshotService?.delegate = self
    }
  }

  func screenshotService(_ screenshotService: UIScreenshotService, generatePDFRepresentationWithCompletion completionHandler: @escaping (Data?, Int, CGRect) -> Void) {
    let windows = screenshotService.windowScene?.windows ?? []
    guard let window = windows.first(where: { $0.isKeyWindow }) ?? windows.first, let page = scrollingPage(in: window) else {
      // Nothing scrolls: iOS offers the screen only
      completionHandler(nil, 0, .zero)
      return
    }
    if let web = page.superview as? WKWebView {
      capture(web, completionHandler)
      return
    }
    capturesRunning += 1
    onCapture(true)
    waitForRows(of: page, last: nil, unchanged: 0, looksLeft: Self.looksAtMost) { [weak self] in
      guard let self = self else {
        completionHandler(nil, 0, .zero)
        return
      }
      let kept = self.range(of: page)
      completionHandler(self.pdf(of: page, kept), 0, self.visiblePart(of: page, in: kept))
      self.capturesRunning -= 1
      if self.capturesRunning == 0 {
        self.onCapture(false)
      }
    }
  }

  // MARK: Which page

  /// The page that takes up most of the screen. It's found by touching the screen all over, so what lies under a sheet, a dialog
  /// or the sidebar doesn't count.
  private func scrollingPage(in window: UIWindow) -> UIScrollView? {
    let columns = 5
    let rows = 12
    var pages: [UIScrollView] = []
    var touched: [Int] = []
    for row in 0..<rows {
      for column in 0..<columns {
        let x = window.bounds.width * (CGFloat(column) + 0.5) / CGFloat(columns)
        let y = window.bounds.height * (CGFloat(row) + 0.5) / CGFloat(rows)
        guard let page = scrollingPage(around: window.hitTest(CGPoint(x: x, y: y), with: nil)) else { continue }
        if let index = pages.firstIndex(where: { $0 === page }) {
          touched[index] += 1
        } else {
          pages.append(page)
          touched.append(1)
        }
      }
    }
    guard let most = touched.max(), most * 4 >= rows * columns, let index = touched.firstIndex(of: most) else { return nil }
    return pages[index]
  }

  private func scrollingPage(around touched: UIView?) -> UIScrollView? {
    var view = touched
    while let current = view {
      if let page = current as? UIScrollView, !(page is UITextView), page.contentSize.height > page.bounds.height + 1 {
        return page
      }
      view = current.superview
    }
    return nil
  }

  // MARK: How much of it

  /// The part of a long page to keep: all of it, or as much as fits around what's on the screen
  private func fitting(_ range: ClosedRange<CGFloat>, around page: UIScrollView) -> ClosedRange<CGFloat> {
    let length = range.upperBound - range.lowerBound
    guard length > Self.tallest else { return range }
    let middle = page.contentOffset.y + page.bounds.height / 2
    let top = min(max(range.lowerBound, middle - Self.tallest / 2), range.upperBound - Self.tallest)
    return top...(top + Self.tallest)
  }

  /// From the first to the last thing drawn around what's on the screen. A list has blank space where its rows aren't drawn, and
  /// a page has some under the header and the tab bar.
  private func range(of page: UIScrollView) -> ClosedRange<CGFloat> {
    let height = max(page.contentSize.height, 1)
    guard let shown = drawn(in: page) else {
      return fitting(0...height, around: page)
    }
    let top = max(0, shown.lowerBound - Self.margin)
    let bottom = max(top + 1, min(height, shown.upperBound + Self.margin))
    return fitting(top...bottom, around: page)
  }

  private func drawn(in page: UIScrollView) -> ClosedRange<CGFloat>? {
    var pieces: [ClosedRange<CGFloat>] = []
    for view in contents(of: page) {
      collect(view, in: page, into: &pieces)
    }
    pieces.sort { $0.lowerBound < $1.lowerBound }

    let screenTop = page.contentOffset.y
    let screenBottom = screenTop + page.bounds.height
    let longestGap = page.bounds.height / 2
    var best: ClosedRange<CGFloat>?
    var bestShown: CGFloat = 0
    var index = 0
    while index < pieces.count {
      let top = pieces[index].lowerBound
      var bottom = pieces[index].upperBound
      index += 1
      while index < pieces.count, pieces[index].lowerBound <= bottom + longestGap {
        bottom = max(bottom, pieces[index].upperBound)
        index += 1
      }
      let shown = min(bottom, screenBottom) - max(top, screenTop)
      if shown > bestShown {
        best = top...bottom
        bestShown = shown
      }
    }
    return best
  }

  private func collect(_ view: UIView, in page: UIScrollView, into pieces: inout [ClosedRange<CGFloat>]) {
    guard !view.isHidden, view.alpha > 0.01 else { return }
    guard draws(view) else {
      for child in view.subviews {
        collect(child, in: page, into: &pieces)
      }
      return
    }
    let frame = view.convert(view.bounds, to: page)
    if frame.width > 0, frame.height > 0, frame.minY.isFinite, frame.maxY.isFinite {
      pieces.append(frame.minY...frame.maxY)
    }
  }

  private func draws(_ view: UIView) -> Bool {
    if isVisible(view.backgroundColor) || view.layer.borderWidth > 0 || view.layer.contents != nil { return true }
    guard view.subviews.isEmpty else { return false }
    // An empty plain View is the room a list or the header leaves
    if view.isMember(of: UIView.self) { return false }
    if let plainView = plainView, view.isMember(of: plainView) { return false }
    return true
  }

  private func isVisible(_ color: UIColor?) -> Bool {
    guard let color = color else { return false }
    return color.cgColor.alpha > 0.01
  }

  /// Lists draw their rows as they come near the screen, and draw more once they hear of the capture. Goes on when the page is
  /// all there, when nothing joins any more (an older update doesn't listen), or when it has taken too long.
  private func waitForRows(of page: UIScrollView, last: ClosedRange<CGFloat>?, unchanged: Int, looksLeft: Int, done: @escaping () -> Void) {
    let now = drawn(in: page)
    let still = last != nil && now == last ? unchanged + 1 : 0
    var complete = false
    if let now = now {
      let wanted = fitting(0...max(page.contentSize.height, 1), around: page)
      complete = now.lowerBound <= wanted.lowerBound + Self.nearEnough && now.upperBound >= wanted.upperBound - Self.nearEnough
    }
    let ready = complete || still >= Self.looksWithoutChange || looksLeft <= 0
    // One look later also when ready, so the last rows are painted
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.lookEvery) { [weak self] in
      guard let self = self, !ready else {
        done()
        return
      }
      self.waitForRows(of: page, last: now, unchanged: still, looksLeft: looksLeft - 1, done: done)
    }
  }

  // MARK: Drawing

  /// What the app put in the page: not the scroll bars, iOS's own effects or the spinner of a pull
  private func contents(of page: UIScrollView) -> [UIView] {
    page.subviews.filter { view in
      let name = NSStringFromClass(type(of: view))
      return !view.isHidden && !(view is UIRefreshControl) && !["_UI", "UIKit.", "_TtC5UIKit"].contains(where: { name.hasPrefix($0) })
    }
  }

  private func pdf(of page: UIScrollView, _ range: ClosedRange<CGFloat>) -> Data {
    let paper = CGRect(x: 0, y: 0, width: page.bounds.width, height: range.upperBound - range.lowerBound)
    let background = backgroundColor(behind: page)
    return UIGraphicsPDFRenderer(bounds: paper).pdfData { pdf in
      pdf.beginPage()
      let context = pdf.cgContext
      context.setFillColor(background.cgColor)
      context.fill(paper)
      context.clip(to: paper)
      for view in contents(of: page) {
        context.saveGState()
        context.translateBy(x: view.frame.minX, y: view.frame.minY - range.lowerBound)
        view.layer.render(in: context)
        context.restoreGState()
      }
    }
  }

  private func backgroundColor(behind page: UIScrollView) -> UIColor {
    var view: UIView? = page
    while let current = view {
      if let color = current.backgroundColor, color.cgColor.alpha > 0.99 {
        return color
      }
      view = current.superview
    }
    return .black
  }

  /// Where the screen is on the page, which iOS shows first. A PDF is measured from its bottom.
  private func visiblePart(of page: UIScrollView, in range: ClosedRange<CGFloat>) -> CGRect {
    let top = max(page.contentOffset.y, range.lowerBound)
    let bottom = min(page.contentOffset.y + page.bounds.height, range.upperBound)
    guard bottom > top else { return .zero }
    return CGRect(x: 0, y: range.upperBound - bottom, width: page.bounds.width, height: bottom - top)
  }

  /// A web page (Google, Wiktionary): WebKit makes the PDF
  private func capture(_ web: WKWebView, _ completionHandler: @escaping (Data?, Int, CGRect) -> Void) {
    let page = web.scrollView
    let screen = visiblePart(of: page, in: 0...max(page.contentSize.height, 1))
    web.createPDF(configuration: WKPDFConfiguration()) { result in
      completionHandler(try? result.get(), 0, screen)
    }
  }
}
