import UIKit
import CoreText
// An in-app restart keeps the process, so a font registered by the code before stays. Plays expo-font's
// loadAsync once per version in one process, then draws as the newest code would
var alias: [String: String] = [:]
func load(_ path: String, _ name: String) {
  let url = URL(fileURLWithPath: path) as CFURL
  var err: Unmanaged<CFError>?
  if alias[name] != nil {
    let gone = CTFontManagerUnregisterFontsForURL(url, .process, &err)
    print("  unregister:", gone, err?.takeRetainedValue().localizedDescription ?? "")
    err = nil
  }
  let ok = CTFontManagerRegisterFontsForURL(url, .process, &err)
  print("  register", path.split(separator: "/").last!, ok, err?.takeRetainedValue().localizedDescription ?? "")
  alias[name] = (CGFont(CGDataProvider(url: url)!)!.postScriptName! as String)
}
func pua(_ c: String) -> String {
  let u = Array(c.utf8)
  return String(UnicodeScalar(0xE000 + Int(u[0] - 97) * 26 + Int(u[1] - 97))!)
}
let args = CommandLine.arguments
let out = args[1]
for (i, path) in args.dropFirst(2).enumerated() {
  let name = path.hasSuffix("v4.ttf") ? "Lyricsionary Flags 2" : "Lyricsionary Flags"
  print("load", i)
  load(path, name)
  var names = UIFont.fontNames(forFamilyName: name)
  if names.isEmpty { names = UIFont.fontNames(forFamilyName: alias[name]!) }
  if names.isEmpty { names = [alias[name]!] }
  print("  names:", names)
  let font = UIFont(name: names[0], size: 60)!
  let s = NSAttributedString(string: ["de", "fr", "gb"].map(pua).joined(), attributes: [.font: font, .foregroundColor: UIColor.white])
  let format = UIGraphicsImageRendererFormat()
  format.scale = 1
  let image = UIGraphicsImageRenderer(size: CGSize(width: 240, height: 90), format: format).image { ctx in
    UIColor(red: 0.06, green: 0.06, blue: 0.1, alpha: 1).setFill()
    ctx.fill(CGRect(x: 0, y: 0, width: 240, height: 90))
    s.draw(at: CGPoint(x: 10, y: 10))
  }
  try! image.pngData()!.write(to: URL(fileURLWithPath: "\(out)-\(i).png"))
}
