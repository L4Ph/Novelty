import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:narou_parser/narou_parser.dart';

/// Whether the Rust/wgpu reader view is available on this platform.
// `--dart-define=TATEGAKI_FLUTTER=true` keeps the old Flutter reader for
// A/B benchmarking against the wgpu view.
bool get isTategakiPlatformViewAvailable =>
    !kIsWeb &&
    Platform.isAndroid &&
    !const bool.fromEnvironment('TATEGAKI_FLUTTER');

/// Converts episode elements into the inline markup the Rust core parses:
/// `｜base《ruby》` for ruby and `\n` for line breaks.
String novelContentToMarkup(
  List<NovelContentElement> elements, {
  required bool isRubyEnabled,
}) {
  final buffer = StringBuffer();
  for (final element in elements) {
    switch (element) {
      case PlainText(:final text):
        buffer.write(text);
      case RubyText(:final base, :final ruby):
        if (isRubyEnabled) {
          buffer
            ..write('｜')
            ..write(base)
            ..write('《')
            ..write(ruby)
            ..write('》');
        } else {
          buffer.write(base);
        }
      case Kenten(:final base, :final mark):
        buffer
          ..write('＃')
          ..write(base)
          ..write('《')
          ..write(mark)
          ..write('》');
      case NewLine():
        buffer.write('\n');
    }
  }
  return buffer.toString();
}

/// Episode body drawn by the Rust/wgpu renderer through a platform view.
class TategakiPlatformView extends StatelessWidget {
  /// Creates the view.
  const TategakiPlatformView({
    required this.elements,
    required this.fontSize,
    required this.lineHeight,
    required this.isRubyEnabled,
    required this.isPageFlip,
    required this.ink,
    required this.paper,
    required this.background,
    super.key,
  });

  /// Episode content.
  final List<NovelContentElement> elements;

  /// Font size in logical pixels.
  final double fontSize;

  /// Column pitch multiplier.
  final double lineHeight;

  /// Whether ruby readings are shown.
  final bool isRubyEnabled;

  /// Whether pages turn one screen at a time (swipe/tap) instead of scrolling.
  final bool isPageFlip;

  /// Text colour.
  final Color ink;

  /// Page colour.
  final Color paper;

  /// Area around the page.
  final Color background;

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return AndroidView(
      viewType: 'novelty/tategaki',
      // Claim touches for the native view eagerly; otherwise Flutter's outer
      // tap/PageView recognizers hold the pointer and moves arrive in a burst
      // at ACTION_UP (visible as jerky scroll).
      gestureRecognizers: const <Factory<OneSequenceGestureRecognizer>>{
        Factory<EagerGestureRecognizer>(EagerGestureRecognizer.new),
      },
      creationParams: <String, Object>{
        'text': novelContentToMarkup(elements, isRubyEnabled: isRubyEnabled),
        'fontSize': fontSize * dpr,
        'lineHeight': lineHeight,
        'isPageFlip': isPageFlip,
        'benchmark': const bool.fromEnvironment('TATEGAKI_BENCH'),
        'ink': ink.toARGB32(),
        'paper': paper.toARGB32(),
        'background': background.toARGB32(),
      },
      creationParamsCodec: const StandardMessageCodec(),
    );
  }
}
