import UIKit
import CoreText
// Loads the flag font the way expo-font does on iPhone, then draws flags the way React Native text does
let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1]) as CFURL
var err: Unmanaged<CFError>?
let ok = CTFontManagerRegisterFontsForURL(url, .process, &err)
print("register:", ok, err?.takeRetainedValue().localizedDescription ?? "")
let cg = CGDataProvider(url: url).flatMap { CGFont($0) }
print("cgFont:", cg != nil, "postScriptName:", (cg?.postScriptName as String?) ?? "nil", "glyphs:", cg?.numberOfGlyphs ?? 0)
let names = UIFont.fontNames(forFamilyName: "Lyricsionary Flags")
print("family names:", names)
let font = UIFont(name: names.first ?? (cg?.postScriptName as String?) ?? "Lyricsionary Flags", size: 60)
print("uiFont:", font?.fontName ?? "nil")
func pua(_ c: String) -> String { let u = Array(c.utf8); return String(UnicodeScalar(0xE000 + Int(u[0] - 97) * 26 + Int(u[1] - 97))!) }
let code = ["de", "us", "gb", "fr", "jp"].map(pua).joined()
let emoji = "🇩🇪🇺🇸🇬🇧🇫🇷🇯🇵"
let rows: [(String, NSAttributedString)] = [
  ("private", NSAttributedString(string: code, attributes: [.font: font ?? UIFont.systemFont(ofSize: 60), .foregroundColor: UIColor.white])),
  ("emoji", NSAttributedString(string: emoji, attributes: [.font: font ?? UIFont.systemFont(ofSize: 60), .foregroundColor: UIColor.white])),
]
for (name, s) in rows {
  let line = CTLineCreateWithAttributedString(s)
  for run in CTLineGetGlyphRuns(line) as! [CTRun] {
    let f = (CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName] as! CTFont
    var glyphs = [CGGlyph](repeating: 0, count: CTRunGetGlyphCount(run)); CTRunGetGlyphs(run, CFRange(), &glyphs)
    print(name, "run font:", CTFontCopyPostScriptName(f), "glyphs:", glyphs, "color:", CTFontGetSymbolicTraits(f).contains(.traitColorGlyphs))
  }
}
let format = UIGraphicsImageRendererFormat(); format.scale = 1
let image = UIGraphicsImageRenderer(size: CGSize(width: 420, height: 320), format: format).image { ctx in
  UIColor(red: 0.06, green: 0.06, blue: 0.1, alpha: 1).setFill(); ctx.fill(CGRect(x: 0, y: 0, width: 420, height: 320))
  // NSString drawing (old React Native) on the first two rows, TextKit (what it lays out with) on the next two
  for (i, row) in rows.enumerated() { row.1.draw(at: CGPoint(x: 10, y: 10 + i * 75)) }
  for (i, row) in rows.enumerated() {
    let storage = NSTextStorage(attributedString: row.1), layout = NSLayoutManager(), box = NSTextContainer(size: CGSize(width: 420, height: 80))
    layout.addTextContainer(box); storage.addLayoutManager(layout)
    layout.drawGlyphs(forGlyphRange: layout.glyphRange(for: box), at: CGPoint(x: 10, y: 160 + i * 75))
  }
}
try! image.pngData()!.write(to: URL(fileURLWithPath: args[2]))
