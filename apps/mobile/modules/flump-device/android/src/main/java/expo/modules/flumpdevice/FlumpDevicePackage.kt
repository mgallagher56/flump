package expo.modules.flumpdevice

import android.app.Activity
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/**
 * Hooks the app's main activity (found by Expo autolinking: a `*Package.kt` that imports
 * `expo.modules.core.interfaces.Package`). It lifts the portrait lock on tablets as the activity
 * starts, before its first frame, and again on resume, in case a foldable was opened or closed
 * while the app was in the background (`TabletOrientation`).
 */
class FlumpDevicePackage : Package {
  override fun createReactActivityLifecycleListeners(
    activityContext: Context,
  ): List<ReactActivityLifecycleListener> =
    listOf(
      object : ReactActivityLifecycleListener {
        override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
          TabletOrientation.apply(activity)
        }

        override fun onResume(activity: Activity) {
          TabletOrientation.apply(activity)
        }
      },
    )
}
