package expo.modules.flumpdevice

import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import android.os.SystemClock
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FlumpDeviceModule : Module() {
  private var registeredOn: Context? = null

  // E12 S18 follow-up: MainActivity declares fontScale in configChanges (app.config.ts) so a text
  // size change keeps the current route. React Native 0.88's DeviceInfoModule caches fontScale and
  // only re-reads it in onHostResume, so a text size changed with the app in front (split screen,
  // quick settings) never reached JS until the app was backgrounded. On every configuration
  // change we call DeviceInfo's onHostResume ourselves: it re-reads fontScale and, if it changed,
  // emits didUpdateDimensions, which useWindowDimensions and PixelRatio.getFontScale follow.
  //
  // Risk: this leans on React Native internals (the module name "DeviceInfo" and it being a
  // LifecycleEventListener whose onHostResume re-reads fontScale; DeviceInfoModule.kt in RN 0.88).
  // If a later RN version renames or reshapes it, the lookup or cast yields null and this does
  // nothing: the app falls back to updating on the next resume, as before. Recheck on RN upgrades.
  private val configurationCallbacks = object : ComponentCallbacks2 {
    override fun onConfigurationChanged(newConfig: Configuration) {
      UiThreadUtil.runOnUiThread {
        refreshDeviceInfo()
        // A foldable opened or closed with the app in front: phone or tablet orientation again.
        appContext.currentActivity?.let { TabletOrientation.apply(it) }
      }
    }

    @Deprecated("Deprecated in Java")
    override fun onLowMemory() = Unit

    override fun onTrimMemory(level: Int) = Unit
  }

  private fun refreshDeviceInfo() {
    val reactContext = appContext.reactContext as? ReactContext ?: return
    if (!reactContext.hasActiveReactInstance()) {
      return
    }
    try {
      (reactContext.getNativeModule("DeviceInfo") as? LifecycleEventListener)?.onHostResume()
    } catch (error: Throwable) {
      // Never crash the app over a text size refresh (Throwable also covers a NoSuchMethodError after
      // an RN upgrade); the next resume picks it up anyway.
    }
  }

  override fun definition() = ModuleDefinition {
    Name("FlumpDevice")

    // The app lock's clock (apps/mobile/src/auth/nativeClock.ts): milliseconds since boot, deep
    // sleep included, which the user cannot set.
    Function("elapsedRealtimeMs") {
      SystemClock.elapsedRealtime().toDouble()
    }

    // Holds a touch on a drag handle, so the list it is in cannot take it: see DragTouchView.
    Constant("hasDragTouch") { true }
    View(DragTouchView::class) {}

    // Moves TalkBack's focus to a view: see ScreenReaderFocus.
    AsyncFunction("focusScreenReader") { viewTag: Int ->
      (appContext.reactContext as? ReactContext)?.let { ScreenReaderFocus.moveTo(it, viewTag) }
      Unit
    }.runOnQueue(Queues.MAIN)

    OnCreate {
      val context = appContext.reactContext?.applicationContext ?: return@OnCreate
      context.registerComponentCallbacks(configurationCallbacks)
      registeredOn = context
    }

    OnDestroy {
      registeredOn?.unregisterComponentCallbacks(configurationCallbacks)
      registeredOn = null
    }
  }
}
