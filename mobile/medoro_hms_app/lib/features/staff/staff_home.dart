import 'package:flutter/material.dart';

class StaffHomeScreen extends StatelessWidget {
  const StaffHomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        ListTile(leading: Icon(Icons.biotech), title: Text('Sample Barcode Collection & Phlebotomy'), subtitle: Text('Scan tube accession & log chain-of-custody')),
        ListTile(leading: Icon(Icons.inventory_2), title: Text('CSSD, Linen & Store Tasks'), subtitle: Text('Sterilization batches & ward issue requests')),
        ListTile(leading: Icon(Icons.badge), title: Text('Duty Roster & Authorized Attendance'), subtitle: Text('Check-in for hospital shift roster')),
        ListTile(leading: Icon(Icons.local_shipping), title: Text('Ambulance & Biomedical Waste Dispatch'), subtitle: Text('Real-time SLA tracking')),
      ],
    );
  }
}
