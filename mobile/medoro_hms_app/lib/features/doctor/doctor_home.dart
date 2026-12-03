import 'package:flutter/material.dart';

class DoctorHomeScreen extends StatelessWidget {
  const DoctorHomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        ListTile(leading: Icon(Icons.queue), title: Text('OPD Waiting Queue'), subtitle: Text('Call next patient token & open Doctor Desk')),
        ListTile(leading: Icon(Icons.edit_note), title: Text('Clinical SOAP & Voice Drafts'), subtitle: Text('AI drafts require physician signature before lock')),
        ListTile(leading: Icon(Icons.bed), title: Text('Inpatient & ICU Rounds'), subtitle: Text('Document daily progress & treatment orders')),
        ListTile(leading: Icon(Icons.warning_amber), title: Text('Critical Lab Value Alerts'), subtitle: Text('Acknowledge panic lab values with audit log')),
      ],
    );
  }
}
