import { beforeEach, describe, expect, it } from 'vitest';
import { FinTrackDB } from '@/lib/db';
import {
  createTransactionOffline,
  deleteTransactionOffline,
  runSync,
  seedDefaultsForUser,
  updateTransactionOffline,
  type RemoteRecord,
  type SyncTransport,
} from '@/lib/sync';
import type { SyncEntity } from '@/types/finance';

class InMemoryTransport implements SyncTransport {
  store = new Map<SyncEntity, Map<string, RemoteRecord>>();
  failNextUpsert = false;

  private getTable(entity: SyncEntity) {
    if (!this.store.has(entity)) {
      this.store.set(entity, new Map());
    }
    return this.store.get(entity)!;
  }

  async upsertRecord(entity: SyncEntity, record: Record<string, unknown>) {
    if (this.failNextUpsert) {
      this.failNextUpsert = false;
      return { data: null, error: 'Simulated network timeout' };
    }

    const table = this.getTable(entity);
    const id = String(record.id);

    // Deduplicate by (user_id, client_id)
    if (entity === 'transactions' && record.client_id) {
      for (const existing of table.values()) {
        if (
          existing.user_id === record.user_id &&
          existing.client_id === record.client_id &&
          existing.id !== id
        ) {
          return { data: existing };
        }
      }
    }

    const existing = table.get(id);
    if (
      existing &&
      Number(existing.version ?? 1) >= Number(record.version ?? 1) &&
      String(existing.updated_at) > String(record.updated_at)
    ) {
      return { data: existing, conflict: existing };
    }

    const saved: RemoteRecord = {
      ...record,
      id,
      user_id: String(record.user_id),
      updated_at: String(record.updated_at ?? new Date().toISOString()),
    };
    table.set(id, saved);
    return { data: saved };
  }

  async fetchUserRecords(entity: SyncEntity, userId: string) {
    const table = this.getTable(entity);
    const rows = Array.from(table.values()).filter(
      (r) => (entity === 'profiles' ? r.id === userId : r.user_id === userId)
    );
    return { data: rows };
  }
}

describe('Offline IndexedDB & Sync Engine', () => {
  let testDb: FinTrackDB;
  let transport: InMemoryTransport;
  const userId = 'user-offline-1';

  beforeEach(async () => {
    testDb = new FinTrackDB(`test-db-${Math.random()}`);
    await testDb.open();
    transport = new InMemoryTransport();
  });

  it('queues offline create, update, and soft delete and syncs when online', async () => {
    const created = await createTransactionOffline(
      userId,
      {
        type: 'expense',
        amount: 25.5,
        title: 'Offline Coffee',
        occurredOn: '2026-12-10',
      },
      testDb
    );

    expect(created.syncStatus).toBe('pending');
    expect(await testDb.syncQueue.count()).toBe(1);

    // Skips sync while offline
    const offlineResult = await runSync(userId, {
      database: testDb,
      transport,
      isOnline: false,
    });
    expect(offlineResult.skippedOffline).toBe(true);
    expect(await testDb.syncQueue.count()).toBe(1);

    // Edit offline coalesces queue item
    const edited = await updateTransactionOffline(
      userId,
      created.id,
      { amount: 30, title: 'Offline Coffee & Pastry' },
      testDb
    );
    expect(edited?.version).toBe(2);
    expect(await testDb.syncQueue.count()).toBe(1);

    // Reconnect and sync
    const syncRes = await runSync(userId, {
      database: testDb,
      transport,
      isOnline: true,
    });
    expect(syncRes.pushed).toBe(1);
    expect(syncRes.failed).toBe(0);
    expect(await testDb.syncQueue.count()).toBe(0);

    const syncedRow = await testDb.transactions.get(created.id);
    expect(syncedRow?.syncStatus).toBe('synced');
    expect(syncedRow?.amount).toBe(30);

    // Soft-delete offline and sync deletion
    await deleteTransactionOffline(userId, created.id, testDb);
    const deleteRes = await runSync(userId, {
      database: testDb,
      transport,
      isOnline: true,
    });
    expect(deleteRes.pushed).toBe(1);
    const deletedLocal = await testDb.transactions.get(created.id);
    expect(deletedLocal?.deletedAt).toBeTruthy();
  });

  it('prevents duplicate transactions using unique clientId', async () => {
    const sharedClientId = '11111111-1111-4111-a111-111111111111';
    const first = await createTransactionOffline(
      userId,
      {
        type: 'expense',
        amount: 50,
        title: 'Internet Bill',
        occurredOn: '2026-12-10',
        clientId: sharedClientId,
      },
      testDb
    );
    const second = await createTransactionOffline(
      userId,
      {
        type: 'expense',
        amount: 50,
        title: 'Internet Bill',
        occurredOn: '2026-12-10',
        clientId: sharedClientId,
      },
      testDb
    );

    expect(first.id).toBe(second.id);
    expect(await testDb.transactions.count()).toBe(1);
  });

  it('retains failed items in queue with retry count and resolves version conflicts', async () => {
    const tx = await createTransactionOffline(
      userId,
      {
        type: 'income',
        amount: 200,
        title: 'Freelance',
        occurredOn: '2026-12-11',
      },
      testDb
    );

    transport.failNextUpsert = true;
    const failedRun = await runSync(userId, {
      database: testDb,
      transport,
      isOnline: true,
    });
    expect(failedRun.failed).toBe(1);
    const errored = await testDb.transactions.get(tx.id);
    expect(errored?.syncStatus).toBe('error');
    expect(errored?.lastSyncError).toContain('Simulated network timeout');

    // Simulate newer server version causing conflict
    transport.store.set(
      'transactions',
      new Map([
        [
          tx.id,
          {
            id: tx.id,
            user_id: userId,
            client_id: tx.clientId,
            type: 'income',
            amount: 250,
            title: 'Freelance (Server Updated)',
            note: '',
            occurred_on: '2026-12-11',
            version: 5,
            updated_at: '2099-01-01T00:00:00.000Z',
            created_at: tx.createdAt,
          },
        ],
      ])
    );

    const conflictRun = await runSync(userId, {
      database: testDb,
      transport,
      isOnline: true,
    });
    expect(conflictRun.conflicts).toBe(1);
    expect(await testDb.syncConflicts.count()).toBe(1);
    const reconciled = await testDb.transactions.get(tx.id);
    expect(reconciled?.amount).toBe(250);
    expect(reconciled?.syncStatus).toBe('synced');
  });
  it('does not queue duplicate defaults when the server already created them (pull before seed)', async () => {
    // What the on_auth_user_created trigger leaves on the server
    for (const [i, name] of ['Salary', 'Food & Dining'].entries()) {
      await transport.upsertRecord('categories', {
        id: `srv-cat-${i}`, user_id: userId, name, type: i ? 'expense' : 'income',
        is_default: true, updated_at: '2026-12-11T00:00:00Z',
      });
    }

    await runSync(userId, { database: testDb, transport, isOnline: true });
    await seedDefaultsForUser(testDb, userId);

    expect(await testDb.categories.count()).toBe(2);
    expect(await testDb.syncQueue.where('entity').equals('categories').count()).toBe(0);
  });
});
