import 'package:flutter/material.dart';
import '../../core/storage/offline_sync_engine.dart';

class NurseHomeScreen extends StatelessWidget {
  final OfflineSyncEngine syncEngine;
  const NurseHomeScreen({super.key, required this.syncEngine});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: const Color(0xFFE1F1EF),
          child: ListTile(
            leading: const Icon(Icons.sync),
            title: Text('Offline Encrypted Queue (${syncEngine.pendingCount} pending)'),
            subtitle: const Text('Controlled offline vitals & MAR queued in SQLCipher for hospital sync'),
          ),
        ),
        const ListTile(leading: Icon(Icons.monitor_heart), title: Text('Ward Bed Vitals & NEWS Alerts'), subtitle: Text('SpO2, BP, Pulse, Temp & fluid IO balance')),
        const ListTile(leading: Icon(Icons.qr_code_scanner), title: Text('Medication Administration Barcode Scan'), subtitle: Text('5-Right verification against active Rx')),
        const ListTile(leading: Icon(Icons.swap_horiz), title: Text('Shift Handover Notes'), subtitle: Text('Structured SBAR ward handover')),
      ],
    );
  }
}
