import ExpoModulesCore
import UIKit

// The app lock's clock (apps/mobile/src/auth/nativeClock.ts). CLOCK_MONOTONIC_RAW is Darwin's
// mach_continuous_time clock: it keeps counting while the phone sleeps (man clock_gettime: "like
// CLOCK_MONOTONIC", which "will continue to increment while the system is asleep") and is
// "unaffected by frequency or time adjustments", so neither setting the wall clock nor NTP slewing
// moves it. CLOCK_MONOTONIC carries no such promise in the man page; CLOCK_UPTIME_RAW and
// systemUptime stop in sleep.
public final class FlumpDeviceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FlumpDevice")

    Function("elapsedRealtimeMs") { () -> Double in
      Double(clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)) / 1e6
    }

    AsyncFunction("arriveAt") { (viewTag: Int) in
      guard let view = self.appContext?.findView(withTag: viewTag, ofType: UIView.self) else {
        return
      }
      UIAccessibility.post(notification: .screenChanged, argument: view)
    }.runOnQueue(.main)
  }
}
