Pod::Spec.new do |s|
  s.name           = 'FullPageScreenshot'
  s.version        = '1.0.0'
  s.summary        = 'Gives iOS the whole scrolling page for a screenshot'
  s.description    = 'Gives iOS the whole scrolling page for the Full Page option of a screenshot'
  s.license        = 'MIT'
  s.author         = 'DleanJeans'
  s.homepage       = 'https://github.com/DleanJeans/lyricsionary'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/DleanJeans/lyricsionary' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
end
