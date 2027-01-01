"""Builds assets/fonts/Flags.ttf: every country's flag, cut round, as a color font (LYR-657).

The art is circle-flags (MIT), with flag-icons' more detailed Portugal (MIT) cut round; the
licenses are in assets/fonts/Flags-LICENSE.txt. English's flag, on the British flag's code points,
is the US one above the diagonal and the British one below. Being a font, a flag emoji in any
text draws with it. Needs picosvg, skia-pathops and fontTools:

    npm pack circle-flags@2.9.0 flag-icons@7.10.0   # then unpack each into its own folder
    python3 scripts/flag-font.py circle-flags/package/flags flag-icons/package/flags/1x1/pt.svg
"""
import re
import sys
from pathlib import Path

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from picosvg.svg import SVG

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'fonts' / 'Flags.ttf'

# A new number whenever the font changes (src/utils/flagFont.ts says why)
FAMILY = 'Lyricsionary Flags 2'

# The app font's line (GoogleSans), so a line with a flag is no taller than one without
UPEM, ASCENT, DESCENT = 1000, 966, -286
# The circle's size, where its foot sits under the baseline, and the space each side
SIZE, FOOT, SIDE = 1000, -140, 60
ADVANCE = SIZE + 2 * SIDE

# Private code points for each flag, which phones draw from this font: they hand a flag emoji to the
# system's emoji font even in a span of this one. Two letters, then the subdivisions (src/utils/flagFont.ts)
PRIVATE, SUBDIVISIONS = 0xE000, ['gb-eng', 'gb-sct', 'gb-wls']
BLACK_FLAG, CANCEL_TAG = 0x1F3F4, 0xE007F
REGIONAL_A, TAG_A = 0x1F1E6, 0xE0061


def shapes(file: Path):
    """The flag's filled shapes as (path, color, opacity), bottom first, in its 512 x 512 box."""
    text = file.read_text()
    # circle-flags cuts each flag with a mask, which is done here instead; sizes in pt aren't read
    text = re.sub(r'<mask[ >].*?</mask>| mask="url\(#\w+\)"', '', text, flags=re.S)
    text = re.sub(r'="([\d.]+)pt"', lambda m: f'="{float(m[1]) * 4 / 3:g}"', text)
    svg = SVG.fromstring(text).topicosvg()
    gradients = {}
    for el in svg.xpath('//svg:linearGradient | //svg:radialGradient'):
        stops = [s.get('stop-color', '#000') for s in el]
        gradients[el.get('id')] = stops[len(stops) // 2] if stops else '#000'
    for shape in svg.shapes():
        fill = shape.fill
        if fill == 'none' or shape.opacity == 0:
            continue
        if fill.startswith('url('):
            fill = gradients[fill[5:-1]]
        yield skia(shape.as_path().d, shape.fill_rule), fill, shape.opacity


def skia(d: str, fill_rule: str = 'nonzero') -> pathops.Path:
    rule = pathops.FillType.EVEN_ODD if fill_rule == 'evenodd' else pathops.FillType.WINDING
    path = pathops.Path(fillType=rule)
    parse_path(d, path.getPen())
    return path


CIRCLE = skia('M256 0C397.385 0 512 114.615 512 256S397.385 512 256 512S0 397.385 0 256S114.615 0 256 0Z')
UPPER = skia('M0 0H512L0 512Z')
LOWER = skia('M512 0V512H0Z')
# The white line between the two halves of English's flag
DIVIDE = skia('M504 0H520L8 512H-8Z')


def cut(path: pathops.Path, to: pathops.Path) -> pathops.Path:
    return pathops.op(path, to, pathops.PathOp.INTERSECTION)


def round_flag(file: Path):
    return [(cut(p, CIRCLE), color, alpha) for p, color, alpha in shapes(file)]


def english_flag(us: Path, gb: Path):
    layers = [(cut(p, LOWER), color, alpha) for p, color, alpha in round_flag(gb)]
    layers += [(cut(p, UPPER), color, alpha) for p, color, alpha in round_flag(us)]
    return layers + [(cut(DIVIDE, CIRCLE), '#fff', 1)]


def glyph(path: pathops.Path):
    """A 512 box path as a TrueType glyph in font units."""
    scale = SIZE / 512
    pen = TTGlyphPen(None)
    flipped = TransformPen(Cu2QuPen(pen, max_err=0.6, reverse_direction=True), (scale, 0, 0, -scale, SIDE, FOOT + SIZE))
    # Even-odd art is rewound first: TrueType fills by winding
    plain = pathops.Path(path)
    plain.simplify(fix_winding=True)
    plain.draw(flipped)
    return pen.glyph()


NAMED = {'red': '#ff0000', 'white': '#ffffff', 'black': '#000000', 'gold': '#ffd700', 'green': '#008000',
         'blue': '#0000ff', 'yellow': '#ffff00', 'silver': '#c0c0c0', 'gray': '#808080', 'maroon': '#800000',
         'navy': '#000080', 'orange': '#ffa500'}


def rgba(color: str, alpha: float):
    c = NAMED.get(color.lower(), color).lstrip('#')
    if len(c) == 3:
        c = ''.join(x * 2 for x in c)
    if len(c) != 6:
        raise ValueError(f'Unknown color {color!r}')
    return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (alpha,)


def sequence(code: str):
    """The code points of a flag's emoji: two regional letters, or a black flag and tags (Wales)."""
    if len(code) == 2:
        return [REGIONAL_A + ord(c) - ord('a') for c in code]
    return [BLACK_FLAG, *(TAG_A + ord(c) - ord('a') for c in code.replace('-', '')), CANCEL_TAG]


def private(code: str) -> int:
    if len(code) == 2:
        return PRIVATE + (ord(code[0]) - ord('a')) * 26 + ord(code[1]) - ord('a')
    return PRIVATE + 26 * 26 + SUBDIVISIONS.index(code)


def main(art: Path, portugal: Path) -> None:
    flags = {f.stem: f for f in sorted(art.glob('*.svg')) if len(f.stem) == 2}
    flags.update({code: art / f'{code}.svg' for code in SUBDIVISIONS})
    flags['pt'] = portugal

    letters = {cp: f'u{cp:04X}' for cp in sorted({cp for code in flags for cp in sequence(code)} | set(range(REGIONAL_A, REGIONAL_A + 26)))}
    empty = TTGlyphPen(None).glyph()
    glyphs = {'.notdef': empty, 'space': empty}
    advances = {'.notdef': ADVANCE, 'space': 300}
    for cp, name in letters.items():
        # A letter or tag only shows inside its flag; alone it's the plain circle, tags take no room
        tag = cp >= TAG_A
        glyphs[name] = empty if tag else glyph(CIRCLE)
        advances[name] = 0 if tag else ADVANCE

    palette, layer_glyphs, color_glyphs, ligatures = [], {}, {}, []
    # Two letters with no flag are the plain circle, never a missing-glyph box
    glyphs['blank'], advances['blank'] = glyph(CIRCLE), ADVANCE
    cmap = {PRIVATE + i: 'blank' for i in range(26 * 26)}
    for code, file in flags.items():
        layers = english_flag(art / 'us.svg', file) if code == 'gb' else round_flag(file)
        base = 'flag_' + code.replace('-', '_')
        # The outline is what's drawn where color fonts aren't
        glyphs[base], advances[base], color_glyphs[base] = glyph(CIRCLE), ADVANCE, []
        for path, color, alpha in layers:
            drawn = glyph(path)
            if not drawn.numberOfContours:
                continue
            drawn.recalcBounds(None)
            key = (tuple(drawn.coordinates), tuple(drawn.endPtsOfContours), bytes(drawn.flags))
            name = layer_glyphs.get(key)
            if not name:
                name = layer_glyphs[key] = f'layer{len(layer_glyphs)}'
                glyphs[name], advances[name] = drawn, ADVANCE
            value = rgba(color, alpha)
            if value not in palette:
                palette.append(value)
            color_glyphs[base].append((name, palette.index(value)))
        ligatures.append((' '.join(letters[cp] for cp in sequence(code)), base))
        cmap[private(code)] = base

    order = list(glyphs)
    fb = FontBuilder(UPEM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({0x20: 'space', **letters, **cmap})
    fb.setupGlyf(glyphs)
    glyf = fb.font['glyf']
    fb.setupHorizontalMetrics({name: (advances[name], getattr(glyf[name], 'xMin', 0)) for name in order})
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT)
    # The PostScript name too: iPhones refuse a font without one, and every flag there was a ? in a box (LYR-665)
    fb.setupNameTable({'familyName': FAMILY, 'styleName': 'Regular',
                       'fullName': FAMILY, 'psName': FAMILY.replace(' ', '')})
    fb.setupOS2(sTypoAscender=ASCENT, sTypoDescender=DESCENT, usWinAscent=ASCENT, usWinDescent=-DESCENT)
    fb.setupPost(keepGlyphNames=False)
    fb.setupCOLR(color_glyphs, version=0)
    fb.setupCPAL([palette])
    rules = ''.join(f'  sub {parts} by {base};\n' for parts, base in ligatures)
    fb.addOpenTypeFeatures(f'languagesystem DFLT dflt;\nfeature ccmp {{\n{rules}}} ccmp;\n')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    fb.save(OUT)
    print(f'{len(ligatures)} flags, {len(order)} glyphs, {len(palette)} colors, {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
