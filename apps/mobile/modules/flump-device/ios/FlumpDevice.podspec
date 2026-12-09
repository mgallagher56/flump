Pod::Spec.new do |s|
  s.name           = 'FlumpDevice'
  s.version        = '0.1.0'
  s.summary        = 'Flump device helpers: a monotonic clock for the app lock'
  s.description    = 'Flump device helpers: a monotonic clock for the app lock'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
