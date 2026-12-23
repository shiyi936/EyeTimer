import 'package:flutter/material.dart';

import '../services/timer_engine.dart';

class HistoryPage extends StatelessWidget {
  final TimerEngine engine;

  const HistoryPage({super.key, required this.engine});

  String _eventLabel(String type) {
    switch (type) {
      case 'rest_complete':
        return '完成休息';
      case 'skip':
        return '跳过本次';
      case 'snooze':
        return '稍后提醒';
      default:
        return type;
    }
  }

  String _formatTime(int ms) {
    final dt = DateTime.fromMillisecondsSinceEpoch(ms);
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    return '${dt.month}/${dt.day} $h:$m';
  }

  @override
  Widget build(BuildContext context) {
    final logs = engine.logs;

    if (logs.isEmpty) {
      return Center(
        child: Text(
          '暂无休息记录',
          style: Theme.of(context).textTheme.bodyMedium,
        ),
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: logs.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (context, index) {
        final item = logs[index];
        return Card(
          child: ListTile(
            leading: Icon(
              item.eventType == 'rest_complete'
                  ? Icons.check_circle_rounded
                  : item.eventType == 'snooze'
                      ? Icons.snooze_rounded
                      : Icons.skip_next_rounded,
            ),
            title: Text(_eventLabel(item.eventType)),
            subtitle: Text(
              '用眼 ${(item.accumulatedBeforeSec / 60).round()} 分钟 · ${item.deviceId}',
            ),
            trailing: Text(
              _formatTime(item.createdAt),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        );
      },
    );
  }
}
