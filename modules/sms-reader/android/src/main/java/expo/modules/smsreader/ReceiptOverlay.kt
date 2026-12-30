package expo.modules.smsreader

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator
import android.widget.LinearLayout
import android.widget.TextView

// Non-blocking, privacy-safe Dynamic Island pill shown via TYPE_ACCESSIBILITY_OVERLAY.
// Requires ZERO extra Android permissions (no SYSTEM_ALERT_WINDOW).
// Never displays amounts, store names, phone numbers, or TrxIDs.
internal class ReceiptOverlay(private val context: Context) {
  private val handler = Handler(Looper.getMainLooper())
  private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  private var root: LinearLayout? = null
  private var iconView: ScanIconView? = null
  private var labelView: TextView? = null
  private var hideRunnable: Runnable? = null

  private fun dp(value: Float): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, context.resources.displayMetrics).toInt()

  private fun ensureView(): Triple<LinearLayout, ScanIconView, TextView> {
    val existing = root
    val existingIcon = iconView
    val existingLabel = labelView
    if (existing != null && existingIcon != null && existingLabel != null) {
      return Triple(existing, existingIcon, existingLabel)
    }

    val pill = LinearLayout(context).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(12f), dp(8f), dp(16f), dp(8f))
      elevation = dp(12f).toFloat()
      background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(99f).toFloat()
        setColor(Color.argb(236, 18, 18, 20))
        setStroke(dp(1f), Color.argb(46, 255, 255, 255))
      }
      alpha = 0f
      translationY = -dp(16f).toFloat()
      scaleX = 0.92f
      scaleY = 0.92f
    }

    val icon = ScanIconView(context)
    val iconParams = LinearLayout.LayoutParams(dp(20f), dp(20f)).apply {
      marginEnd = dp(8f)
    }
    pill.addView(icon, iconParams)

    val label = TextView(context).apply {
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
      letterSpacing = -0.01f
      includeFontPadding = false
    }
    pill.addView(label)

    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      y = dp(46f)
    }

    wm.addView(pill, params)
    root = pill
    iconView = icon
    labelView = label
    return Triple(pill, icon, label)
  }

  fun showSaved(kindLabel: String, duplicate: Boolean) {
    handler.post {
      hideRunnable?.let { handler.removeCallbacks(it) }
      try {
        val (pill, icon, label) = ensureView()
        pill.animate().cancel()
        icon.setState(if (duplicate) ScanIconView.State.DUPLICATE else ScanIconView.State.SAVED)
        label.text = if (duplicate) "Already saved" else "Saved · $kindLabel"

        pill.animate()
          .alpha(1f)
          .translationY(0f)
          .scaleX(1f)
          .scaleY(1f)
          .setDuration(220L)
          .setInterpolator(OvershootInterpolator(1.25f))
          .withEndAction {
            // Subtle Apple-style blink confirmation.
            icon.animate().alpha(0.35f).setDuration(90L).withEndAction {
              icon.animate().alpha(1f).setDuration(140L).start()
            }.start()
          }
          .start()

        val dismiss = Runnable {
          pill.animate()
            .alpha(0f)
            .translationY(-dp(14f).toFloat())
            .scaleX(0.94f)
            .scaleY(0.94f)
            .setDuration(190L)
            .setInterpolator(DecelerateInterpolator())
            .withEndAction { detach() }
            .start()
        }
        hideRunnable = dismiss
        handler.postDelayed(dismiss, if (duplicate) 1050L else 1450L)
      } catch (_: Exception) {
        detach()
      }
    }
  }

  fun detach() {
    hideRunnable?.let { handler.removeCallbacks(it) }
    hideRunnable = null
    val v = root ?: return
    root = null
    iconView = null
    labelView = null
    try {
      wm.removeViewImmediate(v)
    } catch (_: Exception) {
      // View may already be detached during service shutdown.
    }
  }

  // Minimal Face ID-style corner frame + crisp eye/checkmark vector icon.
  private class ScanIconView(context: Context) : View(context) {
    enum class State { SAVED, DUPLICATE }

    private var state: State = State.SAVED
    private val framePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
    }
    private val markPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.FILL
    }
    private val arcRect = RectF()

    fun setState(next: State) {
      state = next
      invalidate()
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val w = width.toFloat()
      val h = height.toFloat()
      val stroke = w * 0.095f
      val pad = stroke * 1.1f
      val arm = w * 0.24f

      val accent = if (state == State.SAVED) Color.rgb(52, 211, 153) else Color.argb(190, 212, 212, 216)
      framePaint.color = accent
      framePaint.strokeWidth = stroke
      markPaint.color = accent
      markPaint.strokeWidth = stroke * 1.05f
      dotPaint.color = accent

      // 4 rounded corner brackets (Face ID scan motif).
      val r = w * 0.14f
      // Top-left
      arcRect.set(pad, pad, pad + r * 2, pad + r * 2)
      canvas.drawArc(arcRect, 180f, 90f, false, framePaint)
      canvas.drawLine(pad + r, pad, pad + arm, pad, framePaint)
      canvas.drawLine(pad, pad + r, pad, pad + arm, framePaint)
      // Top-right
      arcRect.set(w - pad - r * 2, pad, w - pad, pad + r * 2)
      canvas.drawArc(arcRect, 270f, 90f, false, framePaint)
      canvas.drawLine(w - pad - arm, pad, w - pad - r, pad, framePaint)
      canvas.drawLine(w - pad, pad + r, w - pad, pad + arm, framePaint)
      // Bottom-left
      arcRect.set(pad, h - pad - r * 2, pad + r * 2, h - pad)
      canvas.drawArc(arcRect, 90f, 90f, false, framePaint)
      canvas.drawLine(pad + r, h - pad, pad + arm, h - pad, framePaint)
      canvas.drawLine(pad, h - pad - arm, pad, h - pad - r, framePaint)
      // Bottom-right
      arcRect.set(w - pad - r * 2, h - pad - r * 2, w - pad, h - pad)
      canvas.drawArc(arcRect, 0f, 90f, false, framePaint)
      canvas.drawLine(w - pad - arm, h - pad, w - pad - r, h - pad, framePaint)
      canvas.drawLine(w - pad, h - pad - arm, w - pad, h - pad - r, framePaint)

      if (state == State.SAVED) {
        // Crisp checkmark inside the scan frame.
        canvas.drawLine(w * 0.31f, h * 0.52f, w * 0.45f, h * 0.65f, markPaint)
        canvas.drawLine(w * 0.45f, h * 0.65f, w * 0.70f, h * 0.38f, markPaint)
      } else {
        // Calm neutral eye/dot for already-saved receipts.
        canvas.drawCircle(w * 0.5f, h * 0.5f, w * 0.12f, dotPaint)
      }
    }
  }
}
