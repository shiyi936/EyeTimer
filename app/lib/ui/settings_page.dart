import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models/eye_models.dart';
import '../services/timer_engine.dart';

class SettingsPage extends StatefulWidget {
  final TimerEngine engine;

  const SettingsPage({super.key, required this.engine});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  late TextEditingController _workMinCtrl;
  late TextEditingController _restSecCtrl;
  late TextEditingController _idleSecCtrl;
  late TextEditingController _snoozeMinCtrl;
  late TextEditingController _heartbeatSecCtrl;
  late TextEditingController _serverUrlCtrl;
  late TextEditingController _apiTokenCtrl;
  late TextEditingController _userIdCtrl;
  late TextEditingController _deviceNameCtrl;

  late ReminderLevel _reminderLevel;
  late bool _autoStartRest;

  @override
  void initState() {
    super.initState();
    final s = widget.engine.settings;
    _workMinCtrl = TextEditingController(text: '${(s.workDurationSec / 60).round()}');
    _restSecCtrl = TextEditingController(text: '${s.restDurationSec}');
    _idleSecCtrl = TextEditingController(text: '${s.idleThresholdSec}');
    _snoozeMinCtrl = TextEditingController(text: '${(s.snoozeDurationSec / 60).round()}');
    _heartbeatSecCtrl = TextEditingController(text: '${s.heartbeatIntervalSec}');
    _serverUrlCtrl = TextEditingController(text: s.serverUrl);
    _apiTokenCtrl = TextEditingController(text: s.apiToken);
    _userIdCtrl = TextEditingController(text: s.userId);
    _deviceNameCtrl = TextEditingController(text: s.deviceName);
    _reminderLevel = s.reminderLevel;
    _autoStartRest = s.autoStartRest;
  }

  @override
  void dispose() {
    _workMinCtrl.dispose();
    _restSecCtrl.dispose();
    _idleSecCtrl.dispose();
    _snoozeMinCtrl.dispose();
    _heartbeatSecCtrl.dispose();
    _serverUrlCtrl.dispose();
    _apiTokenCtrl.dispose();
    _userIdCtrl.dispose();
    _deviceNameCtrl.dispose();
    super.dispose();
  }

  void _applyPreset({required int workMin, required int restSec}) {
    setState(() {
      _workMinCtrl.text = '$workMin';
      _restSecCtrl.text = '$restSec';
    });
  }

  Future<void> _copyShortcutTemplate() async {
    var base = _serverUrlCtrl.text.trim();
    while (base.endsWith('/')) {
      base = base.substring(0, base.length - 1);
    }
    if (base.isEmpty) {
      base = 'https://eyetimer-sync.你的域名.workers.dev';
    }
    final devId = widget.engine.settings.deviceId;
    final devName = _deviceNameCtrl.text.trim().isEmpty
        ? 'iPhone'
        : _deviceNameCtrl.text.trim();
    final text = 'URL: $base/api/shortcut\n'
        'Method: POST\n'
        'Body (JSON): {"deviceId":"$devId","deviceName":"$devName","platform":"ios","action":"start"}';
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('已复制快捷指令配置示例')),
    );
  }

  Future<void> _save() async {
    final workMin = (int.tryParse(_workMinCtrl.text.trim()) ?? 45).clamp(1, 240);
    final restSec = (int.tryParse(_restSecCtrl.text.trim()) ?? 300).clamp(5, 3600);
    final idleSec = (int.tryParse(_idleSecCtrl.text.trim()) ?? 180).clamp(30, 3600);
    final snoozeMin = (int.tryParse(_snoozeMinCtrl.text.trim()) ?? 5).clamp(1, 60);
    final heartbeatSec = (int.tryParse(_heartbeatSecCtrl.text.trim()) ?? 30).clamp(10, 120);

    final next = widget.engine.settings.copyWith(
      workDurationSec: workMin * 60,
      restDurationSec: restSec,
      idleThresholdSec: idleSec,
      snoozeDurationSec: snoozeMin * 60,
      heartbeatIntervalSec: heartbeatSec,
      reminderLevel: _reminderLevel,
      autoStartRest: _autoStartRest,
      serverUrl: _serverUrlCtrl.text.trim(),
      apiToken: _apiTokenCtrl.text.trim(),
      userId: _userIdCtrl.text.trim().isEmpty ? 'default' : _userIdCtrl.text.trim(),
      deviceName: _deviceNameCtrl.text.trim(),
    );

    await widget.engine.updateSettings(next);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('设置已保存')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('快速预设', style: Theme.of(context).textTheme.titleSmall),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    ActionChip(
                      label: const Text('20-20-20（20分钟/20秒）'),
                      onPressed: () => _applyPreset(workMin: 20, restSec: 20),
                    ),
                    ActionChip(
                      label: const Text('45-5（45分钟/5分钟）'),
                      onPressed: () => _applyPreset(workMin: 45, restSec: 300),
                    ),
                    ActionChip(
                      label: const Text('60-10（60分钟/10分钟）'),
                      onPressed: () => _applyPreset(workMin: 60, restSec: 600),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('自定义护眼规则', style: Theme.of(context).textTheme.titleSmall),
                const SizedBox(height: 12),
                TextField(
                  controller: _workMinCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: '工作时长（分钟）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _restSecCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: '休息时长（秒）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _idleSecCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: '闲置自动暂停阈值（秒，Windows 键鼠检测）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _snoozeMinCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: '稍后提醒时长（分钟）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<ReminderLevel>(
                  value: _reminderLevel,
                  decoration: const InputDecoration(
                    labelText: '提醒方式',
                    border: OutlineInputBorder(),
                  ),
                  items: ReminderLevel.values
                      .map(
                        (lvl) => DropdownMenuItem(
                          value: lvl,
                          child: Text(reminderLevelLabel(lvl)),
                        ),
                      )
                      .toList(),
                  onChanged: (v) {
                    if (v != null) setState(() => _reminderLevel = v);
                  },
                ),
                const SizedBox(height: 8),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('到点自动进入休息倒计时'),
                  subtitle: const Text('关闭时需手动点击“开始休息”'),
                  value: _autoStartRest,
                  onChanged: (v) => setState(() => _autoStartRest = v),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('多端云同步（Cloudflare Workers）', style: Theme.of(context).textTheme.titleSmall),
                const SizedBox(height: 12),
                TextField(
                  controller: _serverUrlCtrl,
                  decoration: const InputDecoration(
                    labelText: '后端地址（留空则为单机模式）',
                    hintText: 'https://eyetimer-sync.xxx.workers.dev',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _apiTokenCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'API Token（可选，如后端设置了 secret）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _userIdCtrl,
                  decoration: const InputDecoration(
                    labelText: '同步账号标识（多端填同一个）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _deviceNameCtrl,
                  decoration: const InputDecoration(
                    labelText: '当前设备名称',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _heartbeatSecCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: '心跳上报间隔（秒，建议 30）',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: _copyShortcutTemplate,
                  icon: const Icon(Icons.copy_rounded, size: 18),
                  label: const Text('复制 iOS 快捷指令 Webhook 示例'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        FilledButton.icon(
          onPressed: _save,
          icon: const Icon(Icons.save_rounded),
          label: const Text('保存并应用'),
        ),
      ],
    );
  }
}
