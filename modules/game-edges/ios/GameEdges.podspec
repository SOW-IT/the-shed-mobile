Pod::Spec.new do |s|
  s.name           = 'GameEdges'
  s.version        = '1.0.0'
  s.summary        = 'Asks iOS to hold back its edge swipes while a game is in front.'
  s.description    = 'Asks iOS to hold back its edge swipes (Notification Centre, Control Centre, the home bar) while a game is in front.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = "**/*.{h,m,swift}"
end
