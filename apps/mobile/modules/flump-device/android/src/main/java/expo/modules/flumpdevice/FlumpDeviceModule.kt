package expo.modules.flumpdevice

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// The app lock's clock (apps/mobile/src/auth/nativeClock.ts): milliseconds since boot, deep sleep
// included, which the user cannot set.
class FlumpDeviceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FlumpDevice")

    Function("elapsedRealtimeMs") {
      SystemClock.elapsedRealtime().toDouble()
    }
  }
}
