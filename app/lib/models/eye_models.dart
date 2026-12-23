enum EyePhase { working, due, resting, snoozed }

enum ReminderLevel { light, medium, strong }

EyePhase parsePhase(String? value) {
  switch (value) {
    case 'due':
      return EyePhase.due;
    case 'resting':
      return EyePhase.resting;
    case 'snoozed':
      return EyePhase.snoozed;
    default:
      return EyePhase.working;
  }
}

ReminderLevel parseReminderLevel(String? value) {
  switch (value) {
    case 'light':
      return ReminderLevel.light;
    case 'medium':
      return ReminderLevel.medium;
    default:
      return ReminderLevel.strong;
  }
}

String reminderLevelLabel(ReminderLevel level) {
  switch (level) {
    case ReminderLevel.light:
      return '轻提醒（角标/提示）';
    case ReminderLevel.medium:
      return '中提醒（顶部提示条）';
    case ReminderLevel.strong:
      return '强提醒（全屏遮罩）';
  }
}

class EyeSettings {
  final int workDurationSec;
  final int restDurationSec;
  final int idleThresholdSec;
  final int snoozeDurationSec;
  final int heartbeatIntervalSec;
  final ReminderLevel reminderLevel;
  final bool autoStartRest;
  final String serverUrl;
  final String apiToken;
  final String userId;
  final String deviceId;
  final String deviceName;

  const EyeSettings({
    this.workDurationSec = 2700,
    this.restDurationSec = 300,
    this.idleThresholdSec = 180,
    this.snoozeDurationSec = 300,
    this.heartbeatIntervalSec = 30,
    this.reminderLevel = ReminderLevel.strong,
    this.autoStartRest = false,
    this.serverUrl = 'https://eyetimer-sync.shiyi-eyetimer.workers.dev',
    this.apiToken = '',
    this.userId = 'default',
    this.deviceId = '',
    this.deviceName = '我的设备',
  });

  bool get syncEnabled => serverUrl.trim().isNotEmpty;

  EyeSettings copyWith({
    int? workDurationSec,
    int? restDurationSec,
    int? idleThresholdSec,
    int? snoozeDurationSec,
    int? heartbeatIntervalSec,
    ReminderLevel? reminderLevel,
    bool? autoStartRest,
    String? serverUrl,
    String? apiToken,
    String? userId,
    String? deviceId,
    String? deviceName,
  }) {
    return EyeSettings(
      workDurationSec: workDurationSec ?? this.workDurationSec,
      restDurationSec: restDurationSec ?? this.restDurationSec,
      idleThresholdSec: idleThresholdSec ?? this.idleThresholdSec,
      snoozeDurationSec: snoozeDurationSec ?? this.snoozeDurationSec,
      heartbeatIntervalSec: heartbeatIntervalSec ?? this.heartbeatIntervalSec,
      reminderLevel: reminderLevel ?? this.reminderLevel,
      autoStartRest: autoStartRest ?? this.autoStartRest,
      serverUrl: serverUrl ?? this.serverUrl,
      apiToken: apiToken ?? this.apiToken,
      userId: userId ?? this.userId,
      deviceId: deviceId ?? this.deviceId,
      deviceName: deviceName ?? this.deviceName,
    );
  }
}

class SyncedDevice {
  final String deviceId;
  final String deviceName;
  final String platform;
  final String status;
  final int heartbeatAt;
  final bool online;

  const SyncedDevice({
    required this.deviceId,
    required this.deviceName,
    required this.platform,
    required this.status,
    required this.heartbeatAt,
    required this.online,
  });

  factory SyncedDevice.fromJson(Map<String, dynamic> json) {
    return SyncedDevice(
      deviceId: json['deviceId']?.toString() ?? '',
      deviceName: json['deviceName']?.toString() ?? '未命名设备',
      platform: json['platform']?.toString() ?? 'unknown',
      status: json['status']?.toString() ?? 'idle',
      heartbeatAt: (json['heartbeatAt'] as num?)?.toInt() ?? 0,
      online: json['online'] == true,
    );
  }
}

class RestLogItem {
  final int id;
  final String deviceId;
  final String eventType;
  final int durationSec;
  final int accumulatedBeforeSec;
  final int createdAt;

  const RestLogItem({
    required this.id,
    required this.deviceId,
    required this.eventType,
    required this.durationSec,
    required this.accumulatedBeforeSec,
    required this.createdAt,
  });

  factory RestLogItem.fromJson(Map<String, dynamic> json) {
    return RestLogItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      deviceId: json['deviceId']?.toString() ?? '',
      eventType: json['eventType']?.toString() ?? '',
      durationSec: (json['durationSec'] as num?)?.toInt() ?? 0,
      accumulatedBeforeSec: (json['accumulatedBeforeSec'] as num?)?.toInt() ?? 0,
      createdAt: (json['createdAt'] as num?)?.toInt() ?? 0,
    );
  }
}
