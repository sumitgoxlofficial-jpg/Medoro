import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';

class PatientHomeScreen extends StatelessWidget {
  final String uhid;
  final String patientName;
  final String qrToken;

  const PatientHomeScreen({
    super.key,
    required this.uhid,
    required this.patientName,
    required this.qrToken,
  });

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                QrImageView(data: 'MEDORO:UHID:$uhid:$qrToken', size: 88),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(patientName, style: Theme.of(context).textTheme.titleMedium),
                      Text('UHID: $uhid', style: const TextStyle(fontFamily: 'monospace')),
                      const SizedBox(height: 6),
                      const Text('Present this QR code at OPD Registration, Lab & Pharmacy'),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        const ListTile(leading: Icon(Icons.calendar_month), title: Text('Book / Reschedule OPD Appointment'), subtitle: Text('Real-time token queue & wait estimate')),
        const ListTile(leading: Icon(Icons.medication), title: Text('E-Prescriptions & Dispenses'), subtitle: Text('View active dosages and refills')),
        const ListTile(leading: Icon(Icons.science), title: Text('Released Lab & Radiology Reports'), subtitle: Text('Verified PDF & digital reports')),
      ],
    );
  }
}
