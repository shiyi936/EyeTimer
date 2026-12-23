import 'dart:ffi';
import 'dart:io' show Platform;

final class _LastInputInfo extends Struct {
  @Uint32()
  external int cbSize;

  @Uint32()
  external int dwTime;
}

typedef _GetLastInputInfoNative = Int32 Function(Pointer<_LastInputInfo> plii);
typedef _GetLastInputInfoDart = int Function(Pointer<_LastInputInfo> plii);
typedef _GetTickCountNative = Uint32 Function();
typedef _GetTickCountDart = int Function();

class PlatformIdleService {
  _GetLastInputInfoDart? _getLastInputInfo;
  _GetTickCountDart? _getTickCount;
  bool _initialized = false;

  void _initWindowsApi() {
    if (_initialized || !Platform.isWindows) return;
    _initialized = true;
    try {
      final user32 = DynamicLibrary.open('user32.dll');
      final kernel32 = DynamicLibrary.open('kernel32.dll');
      _getLastInputInfo = user32
          .lookupFunction<_GetLastInputInfoNative, _GetLastInputInfoDart>(
        'GetLastInputInfo',
      );
      _getTickCount = kernel32
          .lookupFunction<_GetTickCountNative, _GetTickCountDart>(
        'GetTickCount',
      );
    } catch (_) {
      _getLastInputInfo = null;
      _getTickCount = null;
    }
  }

  /// 获取 Windows 系统键鼠闲置秒数；其他平台返回 0
  int getIdleSeconds() {
    if (!Platform.isWindows) return 0;
    _initWindowsApi();
    final fn = _getLastInputInfo;
    final tickFn = _getTickCount;
    if (fn == null || tickFn == null) return 0;

    final info = calloc.allocate(sizeOf<_LastInputInfo>()).cast<_LastInputInfo>();
    try {
      info.ref.cbSize = sizeOf<_LastInputInfo>();
      if (fn(info) == 0) return 0;
      final nowTick = tickFn();
      final diffMs = (nowTick - info.ref.dwTime) & 0xFFFFFFFF;
      return diffMs ~/ 1000;
    } finally {
      calloc.free(info);
    }
  }

  String getPlatformName() {
    if (Platform.isWindows) return 'windows';
    if (Platform.isIOS) return 'ios';
    if (Platform.isMacOS) return 'macos';
    if (Platform.isAndroid) return 'android';
    return 'desktop';
  }
}

/// 简易 calloc 封装（避免额外引入 package:ffi）
final class calloc {
  static final _msvcrt = Platform.isWindows ? DynamicLibrary.open('msvcrt.dll') : null;
  static final _callocFn = _msvcrt?.lookupFunction<
      Pointer<Void> Function(IntPtr num, IntPtr size),
      Pointer<Void> Function(int num, int size)>('calloc');
  static final _freeFn = _msvcrt?.lookupFunction<
      Void Function(Pointer<Void> ptr),
      void Function(Pointer<Void> ptr)>('free');

  static Pointer<Void> allocate(int byteSize, {int count = 1}) {
    final fn = _callocFn;
    if (fn == null) {
      throw UnsupportedError('calloc is only available on Windows');
    }
    return fn(count, byteSize);
  }

  static void free(Pointer<NativeType> pointer) {
    _freeFn?.call(pointer.cast<Void>());
  }
}
