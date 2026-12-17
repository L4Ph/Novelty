package moe.l4ph.novelty

import android.content.Context
import android.graphics.Color
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory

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

    init {
        holder.addCallback(this)
        nativeSetText(handle, text, fontSize, lineHeight, ink, paper, background)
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
    )

    private external fun nativeSetSurface(
        handle: Long,
        surface: android.view.Surface,
        width: Int,
        height: Int,
    )

    private external fun nativeResize(handle: Long, width: Int, height: Int)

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
