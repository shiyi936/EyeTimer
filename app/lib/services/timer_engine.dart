import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../models/eye_models.dart';
import 'platform_idle_service.dart';
import 'storage_service.dart';
import 'sync_service.dart';

class TimerEngine extends ChangeNotifier {
  final StorageService _storage = StorageService();
  final SyncService _sync = SyncService();
  final PlatformIdleService _idle = PlatformIdleService();

  Timer? _tickTimer;
  Timer? _heartbeatTimer;

  EyeSettings _settings = const EyeSettings();
  EyePhase _phase = EyePhase.working;
  int _accumulatedSec = 0;
  int _restRemainSec = 0;
  int _snoozeRemainSec = 0;
  int _todayActiveSec = 0;
  int _todayRestCount = 0;
  int _todaySkipCount = 0;
  bool _isPausedLocally = false;
  bool _isIdle = false;
  bool _isInForeground = true;
  bool _isSyncing = false;
  int _ticksSincePersist = 0;
  String _todayKey = StorageService.currentDayKey();
  String? _syncError;
  DateTime? _lastSyncAt;
  List<SyncedDevice> _devices = const [];
  List<RestLogItem> _localLogs = [];
  List<RestLogItem> _remoteLogs = [];

  EyeSettings get settings => _settings;
  EyePhase get phase => _phase;
  int get accumulatedSec => _accumulatedSec;
  int get restRemainSec => _restRemainSec;
  int get snoozeRemainSec => _snoozeRemainSec;
  int get todayActiveSec => _todayActiveSec;
  int get todayRestCount => _todayRestCount;
  int get todaySkipCount => _todaySkipCount;
  bool get isPausedLocally => _isPausedLocally;
  bool get isIdle => _isIdle;
  bool get isSyncing => _isSyncing;
  String? get syncError => _syncError;
  DateTime? get lastSyncAt => _lastSyncAt;
  List<SyncedDevice> get devices => _devices;
  List<RestLogItem> get logs =>
      _settings.syncEnabled && _remoteLogs.isNotEmpty ? _remoteLogs : _localLogs;

  int get workRemainSec =>
      (_settings.workDurationSec - _accumulatedSec).clamp(0, _settings.workDurationSec);

  double get progress {
    if (_phase == EyePhase.resting) {
      final total = _settings.restDurationSec.clamp(1, 36000);
      return ((total - _restRemainSec) / total).clamp(0.0, 1.0);
    }
    if (_phase == EyePhase.snoozed) return 1.0;
    final total = _settings.workDurationSec.clamp(1, 36000);
    return (_accumulatedSec / total).clamp(0.0, 1.0);
  }

  Future<void> init() async {
    _settings = await _storage.loadSettings();
    final snap = await _storage.loadLocalSnapshot();
    _todayKey = snap.todayKey;
    _accumulatedSec = snap.accumulatedSec;
    _todayActiveSec = snap.todayActiveSec;
    _todayRestCount = snap.todayRestCount;
    _todaySkipCount = snap.todaySkipCount;
    _localLogs = snap.logs;
    notifyListeners();
    _startTimers();
    if (_settings.syncEnabled) {
      await sendHeartbeat();
      await loadHistory();
    }
  }

  void _startTimers() {
    _tickTimer?.cancel();
    _tickTimer = Timer.periodic(const Duration(seconds: 1), (_) => _onTick());
    _restartHeartbeatTimer();
  }

  void _restartHeartbeatTimer() {
    _heartbeatTimer?.cancel();
    final sec = _settings.heartbeatIntervalSec.clamp(10, 120);
    _heartbeatTimer = Timer.periodic(Duration(seconds: sec), (_) {
      if (_settings.syncEnabled) {
        sendHeartbeat();
      }
    });
  }

  void _persistLocal() {
    _storage.saveLocalSnapshot(
      accumulatedSec: _accumulatedSec,
      todayActiveSec: _todayActiveSec,
      todayRestCount: _todayRestCount,
      todaySkipCount: _todaySkipCount,
      logs: _localLogs,
    );
  }

  void _playAlertSound() {
    SystemSound.play(SystemSoundType.alert);
  }

  void onAppLifecycleChanged(bool inForeground) {
    if (_isInForeground == inForeground) return;
    _isInForeground = inForeground;
    if (!inForeground) {
      _persistLocal();
    }
    if (_settings.syncEnabled) {
      sendHeartbeat();
    }
  }

  void _onTick() {
    // 跨天自动清零本地当日统计
    final nowKey = StorageService.currentDayKey();
    if (nowKey != _todayKey) {
      _todayKey = nowKey;
      _todayActiveSec = 0;
      _todayRestCount = 0;
      _todaySkipCount = 0;
      _persistLocal();
    }

    final idleSec = _idle.getIdleSeconds();
    final nowIdle = idleSec >= _settings.idleThresholdSec;
    if (nowIdle != _isIdle) {
      _isIdle = nowIdle;
      if (_settings.syncEnabled) {
        sendHeartbeat();
      }
    }

    if (_phase == EyePhase.resting) {
      if (_restRemainSec > 0) {
        _restRemainSec -= 1;
      } else {
        _playAlertSound();
        completeRest();
        return;
      }
    } else if (_phase == EyePhase.snoozed) {
      if (_snoozeRemainSec > 0) {
        _snoozeRemainSec -= 1;
      } else {
        _phase = EyePhase.due;
        _playAlertSound();
      }
    } else if (_phase == EyePhase.working && !_isPausedLocally && !_isIdle) {
      _accumulatedSec += 1;
      _todayActiveSec += 1;
      _ticksSincePersist += 1;
      if (_ticksSincePersist >= 15) {
        _ticksSincePersist = 0;
        _persistLocal();
      }
      if (_accumulatedSec >= _settings.workDurationSec) {
        _playAlertSound();
        if (_settings.autoStartRest) {
          _phase = EyePhase.resting;
          _restRemainSec = _settings.restDurationSec;
        } else {
          _phase = EyePhase.due;
        }
        _persistLocal();
      }
    }
    notifyListeners();
  }

  String _currentDeviceStatus() {
    if (_phase == EyePhase.resting) return 'resting';
    if (_isPausedLocally) return 'paused';
    if (_isIdle || !_isInForeground) return 'idle';
    return 'active';
  }

  void _applySyncResponse(SyncResponse resp) {
    final prevPhase = _phase;
    _phase = resp.phase;
    _accumulatedSec = resp.accumulatedSec;
    _todayActiveSec = resp.todayActiveSec;
    _todayRestCount = resp.todayRestCount;
    _todaySkipCount = resp.todaySkipCount;
    _devices = resp.devices;
    _lastSyncAt = DateTime.now();
    _syncError = null;

    if (prevPhase != EyePhase.due && resp.phase == EyePhase.due) {
      _playAlertSound();
    }

    if (resp.phase == EyePhase.resting && resp.restEndAt > 0) {
      _restRemainSec = ((resp.restEndAt - resp.serverTime) / 1000).ceil().clamp(0, 86400);
    } else if (resp.phase != EyePhase.resting) {
      _restRemainSec = 0;
    }

    if (resp.phase == EyePhase.snoozed && resp.snoozeUntil > 0) {
      _snoozeRemainSec = ((resp.snoozeUntil - resp.serverTime) / 1000).ceil().clamp(0, 86400);
    } else {
      _snoozeRemainSec = 0;
    }

    _settings = _settings.copyWith(
      workDurationSec: resp.workDurationSec,
      restDurationSec: resp.restDurationSec,
      idleThresholdSec: resp.idleThresholdSec,
      snoozeDurationSec: resp.snoozeDurationSec,
      heartbeatIntervalSec: resp.heartbeatIntervalSec,
      reminderLevel: resp.reminderLevel,
      autoStartRest: resp.autoStartRest,
    );
    _storage.saveSettings(_settings);
    _persistLocal();
    notifyListeners();
  }

  Future<void> sendHeartbeat() async {
    if (!_settings.syncEnabled || _isSyncing) return;
    _isSyncing = true;
    try {
      final resp = await _sync.heartbeat(
        settings: _settings,
        platform: _idle.getPlatformName(),
        status: _currentDeviceStatus(),
      );
      _applySyncResponse(resp);
    } catch (e) {
      _syncError = e.toString();
      notifyListeners();
    } finally {
      _isSyncing = false;
    }
  }

  void togglePause() {
    _isPausedLocally = !_isPausedLocally;
    notifyListeners();
    if (_settings.syncEnabled) {
      sendHeartbeat();
    }
  }

  Future<void> startRest() async {
    _phase = EyePhase.resting;
    _restRemainSec = _settings.restDurationSec;
    notifyListeners();
    if (_settings.syncEnabled) {
      try {
        final resp = await _sync.postAction(settings: _settings, path: '/api/rest/start');
        _applySyncResponse(resp);
      } catch (e) {
        _syncError = e.toString();
        notifyListeners();
      }
    }
  }

  Future<void> completeRest() async {
    final beforeSec = _accumulatedSec;
    _phase = EyePhase.working;
    _accumulatedSec = 0;
    _restRemainSec = 0;
    _snoozeRemainSec = 0;
    _todayRestCount += 1;
    _localLogs = [
      RestLogItem(
        id: DateTime.now().millisecondsSinceEpoch,
        deviceId: _settings.deviceName,
        eventType: 'rest_complete',
        durationSec: _settings.restDurationSec,
        accumulatedBeforeSec: beforeSec,
        createdAt: DateTime.now().millisecondsSinceEpoch,
      ),
      ..._localLogs,
    ];
    _persistLocal();
    notifyListeners();
    if (_settings.syncEnabled) {
      try {
        final resp = await _sync.postAction(settings: _settings, path: '/api/rest/complete');
        _applySyncResponse(resp);
        await loadHistory();
      } catch (e) {
        _syncError = e.toString();
        notifyListeners();
      }
    }
  }

  Future<void> snooze() async {
    _phase = EyePhase.snoozed;
    _snoozeRemainSec = _settings.snoozeDurationSec;
    notifyListeners();
    if (_settings.syncEnabled) {
      try {
        final resp = await _sync.postAction(
          settings: _settings,
          path: '/api/snooze',
          extra: {'durationSec': _settings.snoozeDurationSec},
        );
        _applySyncResponse(resp);
      } catch (e) {
        _syncError = e.toString();
        notifyListeners();
      }
    }
  }

  Future<void> skip() async {
    final beforeSec = _accumulatedSec;
    _phase = EyePhase.working;
    _accumulatedSec = 0;
    _restRemainSec = 0;
    _snoozeRemainSec = 0;
    _todaySkipCount += 1;
    _localLogs = [
      RestLogItem(
        id: DateTime.now().millisecondsSinceEpoch,
        deviceId: _settings.deviceName,
        eventType: 'skip',
        durationSec: 0,
        accumulatedBeforeSec: beforeSec,
        createdAt: DateTime.now().millisecondsSinceEpoch,
      ),
      ..._localLogs,
    ];
    _persistLocal();
    notifyListeners();
    if (_settings.syncEnabled) {
      try {
        final resp = await _sync.postAction(settings: _settings, path: '/api/skip');
        _applySyncResponse(resp);
        await loadHistory();
      } catch (e) {
        _syncError = e.toString();
        notifyListeners();
      }
    }
  }

  Future<void> updateSettings(EyeSettings next) async {
    _settings = next;
    await _storage.saveSettings(next);
    _restartHeartbeatTimer();
    notifyListeners();
    if (next.syncEnabled) {
      try {
        final resp = await _sync.pushSettings(next);
        _applySyncResponse(resp);
      } catch (e) {
        _syncError = e.toString();
        notifyListeners();
      }
    }
  }

  Future<void> loadHistory() async {
    if (!_settings.syncEnabled) return;
    try {
      _remoteLogs = await _sync.fetchHistory(_settings);
      notifyListeners();
    } catch (_) {
      // 忽略历史记录拉取失败，不影响主计时
    }
  }

  @override
  void dispose() {
    _persistLocal();
    _tickTimer?.cancel();
    _heartbeatTimer?.cancel();
    super.dispose();
  }
}
