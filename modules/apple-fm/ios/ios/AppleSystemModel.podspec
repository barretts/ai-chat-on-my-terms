Pod::Spec.new do |s|
  s.name           = 'AppleSystemModel'
  s.version        = '0.1.0'
  s.summary        = 'AI Chat on My Terms bridge to the on-device Apple Foundation Model'
  s.description    = 'Expo native module that streams replies from SystemLanguageModel (FoundationModels, iOS 26 and later).'
  s.license        = { :type => 'MIT' }
  s.author         = 'AI Chat on My Terms'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '17.0' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true
  s.source_files   = '*.swift'
  s.weak_frameworks = 'FoundationModels'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.dependency 'ExpoModulesCore'
end
