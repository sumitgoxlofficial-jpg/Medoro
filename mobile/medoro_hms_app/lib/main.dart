import 'package:flutter/material.dart';
import 'core/security/device_auth_service.dart';
import 'core/storage/offline_sync_engine.dart';
import 'features/doctor/doctor_home.dart';
import 'features/nurse/nurse_home.dart';
import 'features/patient/patient_home.dart';
import 'features/staff/staff_home.dart';

void main() {
  runApp(const MedoroHmsMobileApp());
}

class MedoroHmsMobileApp extends StatelessWidget {
  const MedoroHmsMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Medoro HMS',
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF0B5E5B),
        useMaterial3: true,
      ),
      home: const RoleShellPage(),
    );
  }
}

class RoleShellPage extends StatefulWidget {
  const RoleShellPage({super.key});

  @override
  State<RoleShellPage> createState() => _RoleShellPageState();
}

class _RoleShellPageState extends State<RoleShellPage> {
  final _syncEngine = OfflineSyncEngine();
  MedoroAppRole _role = MedoroAppRole.doctor;

  @override
  Widget build(BuildContext context) {
    final titles = {
      MedoroAppRole.patient: 'Medoro Patient App',
      MedoroAppRole.doctor: 'Medoro Doctor App',
      MedoroAppRole.nurse: 'Medoro Nursing App',
      MedoroAppRole.staff: 'Medoro Staff App',
    };

    return Scaffold(
      appBar: AppBar(
        title: Text(titles[_role]!),
        actions: [
          PopupMenuButton<MedoroAppRole>(
            initialValue: _role,
            onSelected: (r) => setState(() => _role = r),
            itemBuilder: (_) => const [
              PopupMenuItem(value: MedoroAppRole.patient, child: Text('Patient Experience')),
              PopupMenuItem(value: MedoroAppRole.doctor, child: Text('Doctor Experience')),
              PopupMenuItem(value: MedoroAppRole.nurse, child: Text('Nurse Experience')),
              PopupMenuItem(value: MedoroAppRole.staff, child: Text('Hospital Staff Experience')),
            ],
          ),
        ],
      ),
      body: switch (_role) {
        MedoroAppRole.patient => const PatientHomeScreen(
            uhid: 'MED-2026-000001',
            patientName: 'Authenticated Patient Portal',
            qrToken: 'verify-at-server',
          ),
        MedoroAppRole.doctor => const DoctorHomeScreen(),
        MedoroAppRole.nurse => NurseHomeScreen(syncEngine: _syncEngine),
        MedoroAppRole.staff => const StaffHomeScreen(),
      },
    );
  }
}
