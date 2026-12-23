import 'dart:convert';
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models/eye_models.dart';

class LocalSnapshot {
  final String todayKey;
  final int accumulatedSec;
  final int todayActiveSec;
  final int todayRestCount;
  final int todaySkipCount;
  final List<RestLogItem> logs;

  const LocalSnapshot({
    required this.todayKey,
    required this.accumulatedSec,
    required this.todayActiveSec,
    required this.todayRestCount,
    required this.todaySkipCount,
    required this.logs,
  });
}

class StorageService {
  static const _kWorkSec = 'work_duration_sec';
  static const _kRestSec = 'rest_duration_sec';
  static const _kIdleSec = 'idle_threshold_sec';
  static const _kSnoozeSec = 'snooze_duration_sec';
  static const _kHeartbeatSec = 'heartbeat_interval_sec';
  static const _kReminderLevel = 'reminder_level';
  static const _kAutoStartRest = 'auto_start_rest';
  static const _kServerUrl = 'server_url';
  static const _kApiToken = 'api_token';
  static const _kUserId = 'user_id';
  static const _kDeviceId = 'device_id';
  static const _kDeviceName = 'device_name';

  static const _kTodayKey = 'local_today_key';
  static const _kAccumulatedSec = 'local_accumulated_sec';
  static const _kTodayActiveSec = 'local_today_active_sec';
  static const _kTodayRestCount = 'local_today_rest_count';
  static const _kTodaySkipCount = 'local_today_skip_count';
  static const _kLocalLogs = 'local_rest_logs';

  String _defaultDeviceName() {
    if (kIsWeb) return 'Web 浏览器';
    if (Platform.isWindows) return 'Windows 电脑';
    if (Platform.isIOS) return 'iPhone / iPad';
    if (Platform.isMacOS) return 'Mac';
    if (Platform.isAndroid) return 'Android';
    return '我的设备';
  }

  static String currentDayKey() {
    final now = DateTime.now();
    final y = now.year.toString();
    final m = now.month.toString().padLeft(2, '0');
    final d = now.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  Future<EyeSettings> loadSettings() async {
    final prefs = await SharedPreferences.getInstance();
    var deviceId = prefs.getString(_kDeviceId) ?? '';
    if (deviceId.isEmpty) {
      deviceId = const Uuid().v4();
      await prefs.setString(_kDeviceId, deviceId);
    }

    return EyeSettings(
      workDurationSec: prefs.getInt(_kWorkSec) ?? 2700,
      restDurationSec: prefs.getInt(_kRestSec) ?? 300,
      idleThresholdSec: prefs.getInt(_kIdleSec) ?? 180,
      snoozeDurationSec: prefs.getInt(_kSnoozeSec) ?? 300,
      heartbeatIntervalSec: prefs.getInt(_kHeartbeatSec) ?? 30,
      reminderLevel: parseReminderLevel(prefs.getString(_kReminderLevel)),
      autoStartRest: prefs.getBool(_kAutoStartRest) ?? false,
      serverUrl: prefs.getString(_kServerUrl) ??
          'https://eyetimer-sync.shiyi-eyetimer.workers.dev',
      apiToken: prefs.getString(_kApiToken) ?? '',
      userId: prefs.getString(_kUserId) ?? 'default',
      deviceId: deviceId,
      deviceName: prefs.getString(_kDeviceName) ?? _defaultDeviceName(),
    );
  }

  Future<void> saveSettings(EyeSettings settings) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(_kWorkSec, settings.workDurationSec);
    await prefs.setInt(_kRestSec, settings.restDurationSec);
    await prefs.setInt(_kIdleSec, settings.idleThresholdSec);
    await prefs.setInt(_kSnoozeSec, settings.snoozeDurationSec);
    await prefs.setInt(_kHeartbeatSec, settings.heartbeatIntervalSec);
    await prefs.setString(_kReminderLevel, settings.reminderLevel.name);
    await prefs.setBool(_kAutoStartRest, settings.autoStartRest);
    await prefs.setString(_kServerUrl, settings.serverUrl.trim());
    await prefs.setString(_kApiToken, settings.apiToken.trim());
    await prefs.setString(
      _kUserId,
      settings.userId.trim().isEmpty ? 'default' : settings.userId.trim(),
    );
    await prefs.setString(
      _kDeviceName,
      settings.deviceName.trim().isEmpty ? _defaultDeviceName() : settings.deviceName.trim(),
    );
  }

  Future<LocalSnapshot> loadLocalSnapshot() async {
    final prefs = await SharedPreferences.getInstance();
    final today = currentDayKey();
    final savedDay = prefs.getString(_kTodayKey) ?? '';

    List<RestLogItem> logs = [];
    final rawLogs = prefs.getString(_kLocalLogs);
    if (rawLogs != null && rawLogs.isNotEmpty) {
      try {
        final decoded = jsonDecode(rawLogs);
        if (decoded is List) {
          logs = decoded
              .whereType<Map<String, dynamic>>()
              .map(RestLogItem.fromJson)
              .toList();
        }
      } catch (_) {
        // 损坏的本地缓存直接忽略
      }
    }

    if (savedDay != today) {
      return LocalSnapshot(
        todayKey: today,
        accumulatedSec: 0,
        todayActiveSec: 0,
        todayRestCount: 0,
        todaySkipCount: 0,
        logs: logs,
      );
    }

    return LocalSnapshot(
      todayKey: today,
      accumulatedSec: prefs.getInt(_kAccumulatedSec) ?? 0,
      todayActiveSec: prefs.getInt(_kTodayActiveSec) ?? 0,
      todayRestCount: prefs.getInt(_kTodayRestCount) ?? 0,
      todaySkipCount: prefs.getInt(_kTodaySkipCount) ?? 0,
      logs: logs,
    );
  }

  Future<void> saveLocalSnapshot({
    required int accumulatedSec,
    required int todayActiveSec,
    required int todayRestCount,
    required int todaySkipCount,
    required List<RestLogItem> logs,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kTodayKey, currentDayKey());
    await prefs.setInt(_kAccumulatedSec, accumulatedSec);
    await prefs.setInt(_kTodayActiveSec, todayActiveSec);
    await prefs.setInt(_kTodayRestCount, todayRestCount);
    await prefs.setInt(_kTodaySkipCount, todaySkipCount);

    final trimmed = logs.take(40).map((e) => {
          'id': e.id,
          'deviceId': e.deviceId,
          'eventType': e.eventType,
          'durationSec': e.durationSec,
          'accumulatedBeforeSec': e.accumulatedBeforeSec,
          'createdAt': e.createdAt,
        }).toList();
    await prefs.setString(_kLocalLogs, jsonEncode(trimmed));
  }
}
