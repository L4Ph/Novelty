package moe.l4ph.novelty

import android.content.Context
import android.graphics.Color
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory
import kotlin.math.abs

/** Flutter platform view drawing vertical text through the Rust/wgpu renderer. */
class TategakiView(
    context: Context,
    params: Map<String, Any?>,
) : SurfaceView(context), SurfaceHolder.Callback, PlatformView {
    private var handle = nativeCreate()
    private val text = params["text"] as? String ?: ""
    private val fontSize = (params["fontSize"] as? Number)?.toFloat() ?: 36f
    private val lineHeight = (params["lineHeight"] as? Number)?.toFloat() ?: 1.8f
    private val ink = (params["ink"] as? Number)?.toInt() ?: Color.BLACK
    private val paper = (params["paper"] as? Number)?.toInt() ?: Color.WHITE
    private val background = (params["background"] as? Number)?.toInt() ?: Color.LTGRAY
    private val pageFlip = params["isPageFlip"] as? Boolean ?: false
    private val benchmark = params["benchmark"] as? Boolean ?: false
    private val density = resources.displayMetrics.density
    private var downX = 0f
    private var lastX = 0f
    private var moved = false

    init {
        holder.addCallback(this)
        isClickable = true
        nativeSetText(handle, text, fontSize, lineHeight, ink, paper, background, pageFlip, benchmark)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = event.x
                lastX = event.x
                moved = false
            }
            MotionEvent.ACTION_MOVE -> {
                val total = abs(event.x - downX)
                if (total > 8 * density) moved = true
                if (!pageFlip && handle != 0L) {
                    val dx = event.x - lastX
                    if (dx != 0f) nativeScroll(handle, dx)
                    lastX = event.x
                }
            }
            MotionEvent.ACTION_UP -> {
                if (pageFlip && handle != 0L) {
                    val dx = event.x - downX
                    val threshold = 24 * density
                    when {
                        dx > threshold -> nativePage(handle, 1)
                        dx < -threshold -> nativePage(handle, -1)
                        !moved && event.x < width / 3f -> nativePage(handle, 1)
                        !moved && event.x > width * 2f / 3f -> nativePage(handle, -1)
                    }
                }
                performClick()
            }
        }
        return true
    }

    override fun performClick(): Boolean {
        super.performClick()
        return true
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        nativeSetSurface(handle, holder.surface, width, height)
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, w: Int, h: Int) {
        nativeResize(handle, w, h)
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        nativeClearSurface(handle)
    }

    override fun getView(): View = this

    override fun dispose() {
        if (handle != 0L) {
            nativeDestroy(handle)
            handle = 0L
        }
    }

    private external fun nativeCreate(): Long

    private external fun nativeDestroy(handle: Long)

    private external fun nativeSetText(
        handle: Long,
        text: String,
        fontSize: Float,
        lineHeight: Float,
        ink: Int,
        paper: Int,
        background: Int,
        pageFlip: Boolean,
        benchmark: Boolean,
    )

    private external fun nativeSetSurface(
        handle: Long,
        surface: android.view.Surface,
        width: Int,
        height: Int,
    )

    private external fun nativeResize(handle: Long, width: Int, height: Int)

    private external fun nativePage(handle: Long, delta: Int): Boolean

    private external fun nativeScroll(handle: Long, dx: Float): Boolean

    private external fun nativeClearSurface(handle: Long)

    companion object {
        init {
            System.loadLibrary("tategaki")
        }
    }
}

/** Creates [TategakiView]s for `AndroidView(viewType: 'novelty/tategaki')`. */
class TategakiViewFactory : PlatformViewFactory(StandardMessageCodec.INSTANCE) {
    override fun create(context: Context, viewId: Int, args: Any?): PlatformView {
        @Suppress("UNCHECKED_CAST")
        val params = args as? Map<String, Any?> ?: emptyMap()
        return TategakiView(context, params)
    }
}
