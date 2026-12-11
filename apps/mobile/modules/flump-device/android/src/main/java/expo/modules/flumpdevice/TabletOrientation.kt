package expo.modules.flumpdevice

import android.app.Activity
import android.content.pm.ActivityInfo
import android.content.res.Resources

/**
 * Phones stay in portrait, tablets turn (tablet plan, owner pick 11 Dec 2026). The manifest locks
 * MainActivity to portrait (app.config.ts `orientation`), which keeps a phone from ever drawing a
 * landscape first frame. On a tablet the lock is lifted here as the activity starts and whenever
 * the device's shape changes (a foldable opening or closing).
 *
 * Android's own line between phone and tablet is a smallest width of 600 dp (sw600dp): from
 * Android 16 the system ignores orientation locks there for apps that target API 36, so this only
 * changes older tablets, making them match. The display's own configuration is read, not the
 * window's, so a split-screen window on a tablet never asks for portrait.
 */
internal object TabletOrientation {
  const val TABLET_SMALLEST_WIDTH_DP = 600

  fun isTablet(): Boolean =
    Resources.getSystem().configuration.smallestScreenWidthDp >= TABLET_SMALLEST_WIDTH_DP

  fun apply(activity: Activity) {
    val wanted =
      if (isTablet()) {
        ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
      } else {
        ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
      }
    if (activity.requestedOrientation != wanted) {
      activity.requestedOrientation = wanted
    }
  }
}
