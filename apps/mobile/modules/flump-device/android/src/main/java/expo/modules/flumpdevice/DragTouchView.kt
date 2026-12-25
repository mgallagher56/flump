package expo.modules.flumpdevice

import android.content.Context
import android.view.MotionEvent
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * Round the handle of a row that is dragged inside a list (apps/mobile/src/components/ArrangeList/dragTouch.ts).
 *
 * React Native stops the list from scrolling only once JS has answered the touch. A finger that
 * moves off at once gets there first: the list takes the touch and the row is never lifted. This
 * asks as the finger lands, before any move, and Android forgets it when the finger is lifted.
 */
class DragTouchView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_DOWN) {
      parent?.requestDisallowInterceptTouchEvent(true)
    }
    return super.dispatchTouchEvent(event)
  }
}
