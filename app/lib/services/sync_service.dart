import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models/eye_models.dart';

class SyncResponse {
  final int serverTime;
  final EyePhase phase;
  final int accumulatedSec;
  final int restStartedAt;
  final int restEndAt;
  final int snoozeUntil;
  final int workDurationSec;
  final int restDurationSec;
  final int idleThresholdSec;
  final int snoozeDurationSec;
  final int heartbeatIntervalSec;
  final ReminderLevel reminderLevel;
  final bool autoStartRest;
  final int todayActiveSec;
  final int todayRestCount;
  final int todaySkipCount;
  final List<SyncedDevice> devices;

  const SyncResponse({
    required this.serverTime,
    required this.phase,
    required this.accumulatedSec,
    required this.restStartedAt,
    required this.restEndAt,
    required this.snoozeUntil,
    required this.workDurationSec,
    required this.restDurationSec,
    required this.idleThresholdSec,
    required this.snoozeDurationSec,
    required this.heartbeatIntervalSec,
    required this.reminderLevel,
    required this.autoStartRest,
    required this.todayActiveSec,
    required this.todayRestCount,
    required this.todaySkipCount,
    required this.devices,
  });

  factory SyncResponse.fromJson(Map<String, dynamic> json) {
    final s = (json['state'] as Map<String, dynamic>?) ?? {};
    final rawDevices = (json['devices'] as List<dynamic>?) ?? [];
    return SyncResponse(
      serverTime: (json['serverTime'] as num?)?.toInt() ??
          DateTime.now().millisecondsSinceEpoch,
      phase: parsePhase(s['phase']?.toString()),
      accumulatedSec: (s['accumulatedSec'] as num?)?.toInt() ?? 0,
      restStartedAt: (s['restStartedAt'] as num?)?.toInt() ?? 0,
      restEndAt: (s['restEndAt'] as num?)?.toInt() ?? 0,
      snoozeUntil: (s['snoozeUntil'] as num?)?.toInt() ?? 0,
      workDurationSec: (s['workDurationSec'] as num?)?.toInt() ?? 2700,
      restDurationSec: (s['restDurationSec'] as num?)?.toInt() ?? 300,
      idleThresholdSec: (s['idleThresholdSec'] as num?)?.toInt() ?? 180,
      snoozeDurationSec: (s['snoozeDurationSec'] as num?)?.toInt() ?? 300,
      heartbeatIntervalSec: (s['heartbeatIntervalSec'] as num?)?.toInt() ?? 30,
      reminderLevel: parseReminderLevel(s['reminderLevel']?.toString()),
      autoStartRest: s['autoStartRest'] == true,
      todayActiveSec: (s['todayActiveSec'] as num?)?.toInt() ?? 0,
      todayRestCount: (s['todayRestCount'] as num?)?.toInt() ?? 0,
      todaySkipCount: (s['todaySkipCount'] as num?)?.toInt() ?? 0,
      devices: rawDevices
          .whereType<Map<String, dynamic>>()
          .map(SyncedDevice.fromJson)
          .toList(),
    );
  }
}

class SyncService {
  final http.Client _client = http.Client();

  String _normalizeBase(String url) {
    var trimmed = url.trim();
    while (trimmed.endsWith('/')) {
      trimmed = trimmed.substring(0, trimmed.length - 1);
    }
    return trimmed;
  }

  Map<String, String> _headers(EyeSettings settings) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'X-User-Id': settings.userId.trim().isEmpty ? 'default' : settings.userId.trim(),
    };
    if (settings.apiToken.trim().isNotEmpty) {
      headers['Authorization'] = 'Bearer ${settings.apiToken.trim()}';
    }
    return headers;
  }

  Future<SyncResponse> heartbeat({
    required EyeSettings settings,
    required String platform,
    required String status,
  }) async {
    final uri = Uri.parse('${_normalizeBase(settings.serverUrl)}/api/heartbeat');
    final resp = await _client
        .post(
          uri,
          headers: _headers(settings),
          body: jsonEncode({
            'deviceId': settings.deviceId,
            'deviceName': settings.deviceName,
            'platform': platform,
            'status': status,
            'appVersion': '0.1.0',
          }),
        )
        .timeout(const Duration(seconds: 8));
    if (resp.statusCode != 200) {
      throw Exception('HTTP ${resp.statusCode}');
    }
    return SyncResponse.fromJson(jsonDecode(resp.body) as Map<String, dynamic>);
  }

  Future<SyncResponse> postAction({
    required EyeSettings settings,
    required String path,
    Map<String, dynamic>? extra,
  }) async {
    final uri = Uri.parse('${_normalizeBase(settings.serverUrl)}$path');
    final body = <String, dynamic>{
      'deviceId': settings.deviceId,
      ...?extra,
    };
    final resp = await _client
        .post(uri, headers: _headers(settings), body: jsonEncode(body))
        .timeout(const Duration(seconds: 8));
    if (resp.statusCode != 200) {
      throw Exception('HTTP ${resp.statusCode}');
    }
    return SyncResponse.fromJson(jsonDecode(resp.body) as Map<String, dynamic>);
  }

  Future<SyncResponse> pushSettings(EyeSettings settings) async {
    return postAction(
      settings: settings,
      path: '/api/settings',
      extra: {
        'workDurationSec': settings.workDurationSec,
        'restDurationSec': settings.restDurationSec,
        'idleThresholdSec': settings.idleThresholdSec,
        'snoozeDurationSec': settings.snoozeDurationSec,
        'heartbeatIntervalSec': settings.heartbeatIntervalSec,
        'reminderLevel': settings.reminderLevel.name,
        'autoStartRest': settings.autoStartRest,
      },
    );
  }

  Future<List<RestLogItem>> fetchHistory(EyeSettings settings) async {
    final uri = Uri.parse('${_normalizeBase(settings.serverUrl)}/api/history?limit=40');
    final resp = await _client
        .get(uri, headers: _headers(settings))
        .timeout(const Duration(seconds: 8));
    if (resp.statusCode != 200) {
      throw Exception('HTTP ${resp.statusCode}');
    }
    final data = jsonDecode(resp.body) as Map<String, dynamic>;
    final list = (data['logs'] as List<dynamic>?) ?? [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(RestLogItem.fromJson)
        .toList();
  }
}
