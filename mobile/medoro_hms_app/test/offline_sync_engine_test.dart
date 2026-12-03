import 'package:flutter_test/flutter_test.dart';
import 'package:medoro_hms_app/core/storage/offline_sync_engine.dart';

void main() {
  test('OfflineSyncEngine queues and hashes delta batches deterministically', () {
    final engine = OfflineSyncEngine();
    engine.enqueue(
      SyncQueueItem(
        id: '1',
        entity: 'NursingRecord',
        recordId: 'nr-1',
        op: 'insert',
        payload: {'vitalsSpo2': 98, 'vitalsPulse': 76},
        createdAt: DateTime.utc(2026, 12, 3),
      ),
    );
    expect(engine.pendingCount, 1);
    final batch = engine.drainBatch();
    expect(batch.length, 1);
    expect(engine.pendingCount, 0);
    final sha = OfflineSyncEngine.computeBatchSha256(batch);
    expect(sha.length, 64);
  });
}
