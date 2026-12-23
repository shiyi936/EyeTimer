import 'package:flutter/material.dart';

import 'app_theme.dart';
import 'models/eye_models.dart';
import 'services/timer_engine.dart';
import 'ui/history_page.dart';
import 'ui/home_page.dart';
import 'ui/rest_overlay.dart';
import 'ui/settings_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const EyeTimerApp());
}

class EyeTimerApp extends StatefulWidget {
  const EyeTimerApp({super.key});

  @override
  State<EyeTimerApp> createState() => _EyeTimerAppState();
}

class _EyeTimerAppState extends State<EyeTimerApp> with WidgetsBindingObserver {
  final TimerEngine _engine = TimerEngine();
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _engine.init();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final inForeground = state == AppLifecycleState.resumed;
    _engine.onAppLifecycleChanged(inForeground);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _engine.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'EyeTimer',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      home: ListenableBuilder(
        listenable: _engine,
        builder: (context, _) {
          final showStrongOverlay =
              _engine.settings.reminderLevel == ReminderLevel.strong &&
                  (_engine.phase == EyePhase.resting ||
                      _engine.phase == EyePhase.due);

          return Stack(
            children: [
              Scaffold(
                appBar: AppBar(
                  title: const Text('EyeTimer 护眼计时'),
                ),
                body: IndexedStack(
                  index: _tabIndex,
                  children: [
                    HomePage(engine: _engine),
                    HistoryPage(engine: _engine),
                    SettingsPage(engine: _engine),
                  ],
                ),
                bottomNavigationBar: NavigationBar(
                  selectedIndex: _tabIndex,
                  onDestinationSelected: (i) {
                    setState(() => _tabIndex = i);
                    if (i == 1) _engine.loadHistory();
                  },
                  destinations: const [
                    NavigationDestination(
                      icon: Icon(Icons.timer_outlined),
                      selectedIcon: Icon(Icons.timer_rounded),
                      label: '计时',
                    ),
                    NavigationDestination(
                      icon: Icon(Icons.history_outlined),
                      selectedIcon: Icon(Icons.history_rounded),
                      label: '记录',
                    ),
                    NavigationDestination(
                      icon: Icon(Icons.settings_outlined),
                      selectedIcon: Icon(Icons.settings_rounded),
                      label: '设置',
                    ),
                  ],
                ),
              ),
              if (showStrongOverlay) RestOverlay(engine: _engine),
            ],
          );
        },
      ),
    );
  }
}
