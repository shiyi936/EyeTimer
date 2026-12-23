import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';

import '../models/eye_models.dart';
import '../services/timer_engine.dart';

class HomePage extends StatelessWidget {
  final TimerEngine engine;

  const HomePage({super.key, required this.engine});

  String _formatMMSS(int sec) {
    final s = sec < 0 ? 0 : sec;
    final m = s ~/ 60;
    final r = s % 60;
    return '${m.toString().padLeft(2, '0')}:${r.toString().padLeft(2, '0')}';
  }

  String _formatDuration(int sec) {
    final m = sec ~/ 60;
    if (m < 60) return '${m}m';
    return '${m ~/ 60}h ${m % 60}m';
  }

  String _phaseLabel() {
    if (engine.isPausedLocally) return '已暂停';
    if (engine.isIdle && engine.phase == EyePhase.working) return '闲置暂停';
    switch (engine.phase) {
      case EyePhase.working:
        return '用眼中';
      case EyePhase.due:
        return '该休息啦';
      case EyePhase.resting:
        return '休息中';
      case EyePhase.snoozed:
        return '稍后提醒';
    }
  }

  int _displaySeconds() {
    switch (engine.phase) {
      case EyePhase.resting:
        return engine.restRemainSec;
      case EyePhase.snoozed:
        return engine.snoozeRemainSec;
      case EyePhase.due:
        return 0;
      case EyePhase.working:
        return engine.workRemainSec;
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final isAlert = engine.phase == EyePhase.due || engine.phase == EyePhase.snoozed;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
      children: [
        // 顶部中提醒横幅
        if (engine.phase == EyePhase.due &&
            engine.settings.reminderLevel == ReminderLevel.medium)
          Card(
            color: cs.tertiaryContainer,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  Icon(Icons.notifications_active_rounded, color: cs.onTertiaryContainer),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      '已到达休息时间，建议远眺放松。',
                      style: TextStyle(color: cs.onTertiaryContainer, fontWeight: FontWeight.w600),
                    ),
                  ),
                  FilledButton(onPressed: engine.startRest, child: const Text('休息')),
                ],
              ),
            ),
          ),

        Card(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 20),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Chip(
                      label: Text(_phaseLabel()),
                      backgroundColor: isAlert ? cs.tertiaryContainer : cs.primaryContainer,
                      side: BorderSide.none,
                    ),
                    Text(
                      engine.settings.syncEnabled
                          ? (engine.syncError == null ? '云端已同步' : '同步重试中')
                          : '单机模式',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: engine.syncError == null ? cs.primary : cs.error,
                          ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: 220,
                  height: 220,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      SizedBox(
                        width: 210,
                        height: 210,
                        child: CircularProgressIndicator(
                          value: engine.progress,
                          strokeWidth: 14,
                          strokeCap: StrokeCap.round,
                          backgroundColor: cs.primary.withAlpha(36),
                          valueColor: AlwaysStoppedAnimation<Color>(
                            isAlert ? cs.tertiary : cs.primary,
                          ),
                        ),
                      ),
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            engine.phase == EyePhase.resting ? '剩余休息' : '距下次休息',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _formatMMSS(_displaySeconds()),
                            style: const TextStyle(
                              fontSize: 44,
                              fontWeight: FontWeight.w700,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '已用 ${_formatMMSS(engine.accumulatedSec)} / ${_formatMMSS(engine.settings.workDurationSec)}',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  alignment: WrapAlignment.center,
                  children: [
                    FilledButton.icon(
                      onPressed: engine.phase == EyePhase.resting
                          ? engine.completeRest
                          : engine.startRest,
                      icon: Icon(
                        engine.phase == EyePhase.resting
                            ? Icons.check_rounded
                            : Icons.spa_rounded,
                      ),
                      label: Text(
                        engine.phase == EyePhase.resting ? '完成休息' : '立即休息',
                      ),
                    ),
                    OutlinedButton.icon(
                      onPressed: engine.togglePause,
                      icon: Icon(
                        engine.isPausedLocally ? Icons.play_arrow_rounded : Icons.pause_rounded,
                      ),
                      label: Text(engine.isPausedLocally ? '继续计时' : '暂停计时'),
                    ),
                    OutlinedButton(
                      onPressed: engine.snooze,
                      child: Text('稍后 ${(engine.settings.snoozeDurationSec / 60).round()}m'),
                    ),
                    TextButton(
                      onPressed: engine.skip,
                      child: const Text('跳过本次'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // 今日统计
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('今日统计', style: Theme.of(context).textTheme.titleSmall),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: _StatTile(
                        label: '累计用眼',
                        value: _formatDuration(engine.todayActiveSec),
                      ),
                    ),
                    Expanded(
                      child: _StatTile(
                        label: '完成休息',
                        value: '${engine.todayRestCount}',
                      ),
                    ),
                    Expanded(
                      child: _StatTile(
                        label: '跳过次数',
                        value: '${engine.todaySkipCount}',
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // 多端设备状态
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('多端设备状态', style: Theme.of(context).textTheme.titleSmall),
                    if (engine.settings.syncEnabled)
                      IconButton(
                        tooltip: '立即同步',
                        onPressed: engine.sendHeartbeat,
                        icon: const Icon(Icons.refresh_rounded, size: 20),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                if (!engine.settings.syncEnabled)
                  Text(
                    '当前为单机模式。前往“设置”填入 Cloudflare Workers 地址即可开启 Windows / iPhone / iPad 多端累计计时。',
                    style: Theme.of(context).textTheme.bodySmall,
                  )
                else if (engine.devices.isEmpty)
                  Text(
                    '暂无其他设备上报心跳。',
                    style: Theme.of(context).textTheme.bodySmall,
                  )
                else
                  ...engine.devices.map(
                    (d) => ListTile(
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      leading: Icon(
                        d.platform == 'windows'
                            ? Icons.desktop_windows_rounded
                            : d.platform == 'ios' || d.platform == 'ipados'
                                ? Icons.phone_iphone_rounded
                                : Icons.devices_rounded,
                        color: d.online && d.status == 'active'
                            ? cs.primary
                            : cs.outline,
                      ),
                      title: Text(d.deviceName),
                      subtitle: Text(
                        '${d.platform} · ${d.online ? (d.status == 'active' ? '活跃中' : d.status == 'resting' ? '休息中' : '闲置') : '离线'}',
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  final String label;
  final String value;

  const _StatTile({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(
          value,
          style: const TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.w700,
            fontFeatures: [FontFeature.tabularFigures()],
          ),
        ),
        const SizedBox(height: 4),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}
