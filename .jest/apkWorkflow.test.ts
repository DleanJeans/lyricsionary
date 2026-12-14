import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'

describe('EAS APK workflow', () => {
  const wf = readFileSync('.eas/workflows/apk.yml', 'utf8')
  it('zips the APK with the old CI naming', () => {
    expect(wf).toContain('lyricsionary-dev-preview-$ts')
    expect(wf).toContain("TZ=Asia/Ho_Chi_Minh date +'%Y%m%d-%H%M%S'")
    expect(wf).toContain('zip "$name.zip" "$name.apk"')
    expect(wf).toContain('needs: [build_apk]')
  })
  it('builds arm64-v8a only for preview', () => {
    const eas = JSON.parse(readFileSync('eas.json', 'utf8'))
    expect(eas.build.preview.env.ORG_GRADLE_PROJECT_reactNativeArchitectures).toBe('arm64-v8a')
  })
})
