class PlatformIdleService {
  /// 当前平台返回系统键鼠闲置秒数（Web/移动端返回 0）
  int getIdleSeconds() => 0;

  String getPlatformName() => 'web';
}
