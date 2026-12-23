import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';

import '../models/eye_models.dart';
import '../services/timer_engine.dart';

class RestOverlay extends StatelessWidget {
  final TimerEngine engine;

  const RestOverlay({super.key, required this.engine});

  String _formatMMSS(int sec) {
    final s = sec < 0 ? 0 : sec;
    final m = s ~/ 60;
    final r = s % 60;
    return '${m.toString().padLeft(2, '0')}:${r.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final isDue = engine.phase == EyePhase.due;
    final remain = isDue ? engine.settings.restDurationSec : engine.restRemainSec;

    return Positioned.fill(
      child: Material(
        color: const Color(0xEB0E1A14),
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    isDue ? Icons.visibility_off_rounded : Icons.spa_rounded,
                    size: 64,
                    color: const Color(0xFF7CD4A6),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    isDue ? '该让眼睛休息一下了' : '请远眺 6 米外，放松双眼',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 26,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    _formatMMSS(remain),
                    style: const TextStyle(
                      color: Color(0xFF9BE7BF),
                      fontSize: 72,
                      fontWeight: FontWeight.w700,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                  const SizedBox(height: 28),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    alignment: WrapAlignment.center,
                    children: [
                      if (isDue)
                        FilledButton.icon(
                          onPressed: engine.startRest,
                          icon: const Icon(Icons.play_arrow_rounded),
                          label: const Text('开始休息倒计时'),
                        ),
                      FilledButton.tonalIcon(
                        onPressed: engine.completeRest,
                        icon: const Icon(Icons.check_rounded),
                        label: const Text('已完成休息'),
                      ),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white70,
                          side: const BorderSide(color: Colors.white24),
                        ),
                        onPressed: engine.snooze,
                        child: Text(
                          '稍后 ${(engine.settings.snoozeDurationSec / 60).round()} 分钟',
                        ),
                      ),
                      TextButton(
                        style: TextButton.styleFrom(foregroundColor: Colors.white54),
                        onPressed: engine.skip,
                        child: const Text('跳过本次'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
