package expo.modules.flumpdevice

import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityNodeInfo
import com.facebook.react.bridge.ReactContext
import com.facebook.react.uimanager.UIManagerHelper

/**
 * Moves TalkBack to a view (apps/mobile/src/device/focusScreenReader.ts). React Native only sends
 * TYPE_VIEW_FOCUSED, which TalkBack reads out without moving to the view.
 *
 * The view takes Android's input focus as well as TalkBack's, as a heading with tabindex -1 does on
 * web. That scrolls it into view (TalkBack leaves a view that is off screen), and the control that
 * was pressed no longer holds input focus: if it then goes, Android would hand its focus to some
 * other control, and TalkBack would follow.
 *
 * JS asks from an effect, which can run before React Native has put the same render's new views on
 * screen (a menu's title as the menu opens). So it looks again each frame until the view is on
 * screen, for half a second at most: a view that never comes, or has gone, is left alone. Nothing
 * happens while no screen reader is on.
 */
internal object ScreenReaderFocus {
  private const val RETRY_MS = 16L
  private const val MAX_TRIES = 30
  private val main = Handler(Looper.getMainLooper())

  /** Call on the main thread. */
  fun moveTo(context: ReactContext, viewTag: Int, triesLeft: Int = MAX_TRIES) {
    if (!screenReaderOn(context)) {
      return
    }
    val view = find(context, viewTag)
    if (view != null && isOnScreen(view)) {
      takeInputFocus(view)
      view.performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null)
    } else if (triesLeft > 1) {
      main.postDelayed({ moveTo(context, viewTag, triesLeft - 1) }, RETRY_MS)
    }
  }

  /**
   * Attached, sized and in the window that has focus. The size is read, not `isLaidOut`: that mark
   * stayed false for a sheet's title and for a section of a long page, both drawn and in place, so
   * neither was ever moved to (Android 17 emulator, 22 December 2026).
   */
  private fun isOnScreen(view: View): Boolean =
    view.isAttachedToWindow && view.width > 0 && view.height > 0 && view.hasWindowFocus()

  private fun screenReaderOn(context: Context): Boolean {
    val manager = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
    return manager?.isTouchExplorationEnabled == true
  }

  /**
   * Focusable only while it holds the focus, unless it was already. A view nobody can press (a
   * heading) is drawn without the grey box Android puts behind a view with input focus (Android 8
   * and later).
   */
  private fun takeInputFocus(view: View) {
    if (view.isFocused) {
      // Still holding it from last time (Reset pressed twice): what to put back is already kept,
      // and only the scroll is left to do.
      view.requestRectangleOnScreen(Rect(0, 0, view.width, view.height), true)
      return
    }
    val focusable = view.isFocusable
    val inTouchMode = view.isFocusableInTouchMode
    val before = view.onFocusChangeListener
    if (!view.isClickable) {
      highlight(view, false)
    }
    view.isFocusable = true
    view.isFocusableInTouchMode = true
    if (!view.requestFocus()) {
      view.isFocusableInTouchMode = inTouchMode
      view.isFocusable = focusable
      highlight(view, true)
      return
    }
    view.setOnFocusChangeListener { changed, hasFocus ->
      before?.onFocusChange(changed, hasFocus)
      if (!hasFocus) {
        changed.onFocusChangeListener = before
        changed.isFocusableInTouchMode = inTouchMode
        changed.isFocusable = focusable
        highlight(changed, true)
      }
    }
  }

  private fun highlight(view: View, on: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      view.defaultFocusHighlightEnabled = on
    }
  }

  private fun find(context: ReactContext, viewTag: Int): View? {
    if (!context.hasActiveReactInstance()) {
      return null
    }
    return try {
      UIManagerHelper.getUIManagerForReactTag(context, viewTag)?.resolveView(viewTag)
    } catch (error: RuntimeException) {
      // React Native throws for a view it has made room for but not created yet.
      null
    }
  }
}
