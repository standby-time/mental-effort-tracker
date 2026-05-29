// StorageManager.ts
// Responsibilities:
//   1. Save each game/decision data to local phone storage (AsyncStorage)
//   2. Batch upload unsynchronized local data to backend API -> MySQL when network is available

import AsyncStorage from '@react-native-async-storage/async-storage';
// import NetInfo from '@react-native-community/netinfo';

// ============================================================
// ⚙️  Configuration Area: Only need to modify here
// ============================================================
const USER_ID = 'U001';                                    // Hardcoded user ID
const API_BASE_URL = 'https://earmark-dart-cheating.ngrok-free.dev';  // Permanent ngrok address
// ============================================================

// Local storage key prefix
const STORAGE_KEY_PREFIX = 'pending_record_';
const STORAGE_INDEX_KEY  = 'pending_record_index';        // Tracks the current maximum sequence number

// ----------------------------------------------------------------
// Internal utility: Generate an auto-incrementing local sequence number to use as AsyncStorage key
// ----------------------------------------------------------------
async function getNextLocalId(): Promise<number> {
  const raw = await AsyncStorage.getItem(STORAGE_INDEX_KEY);
  const next = raw ? parseInt(raw) + 1 : 1;
  await AsyncStorage.setItem(STORAGE_INDEX_KEY, String(next));
  return next;
}

// ----------------------------------------------------------------
// Internal utility: List all local keys that have not yet been synchronized
// ----------------------------------------------------------------
async function getPendingKeys(): Promise<string[]> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    // getAllKeys returns readonly string[] in some versions, need to convert
    const keysArray = Array.from(allKeys || []);
    return keysArray.filter(k => k.startsWith(STORAGE_KEY_PREFIX));
  } catch (e) {
    console.error('[StorageManager] getPendingKeys failed', e);
    return [];
  }
}

// ================================================================
// Exported StorageManager
// ================================================================
export const StorageManager = {

  // --------------------------------------------------------------
  // saveData(rawData)
  // Called by App.tsx to store one game/decision result locally
  // The type field of rawData determines how to map to MySQL columns
  // --------------------------------------------------------------
  async saveData(rawData: Record<string, any>): Promise<void> {
    try {
      console.log('[StorageManager] saveData started', rawData);

      const localId = await getNextLocalId();
      console.log('[StorageManager] localId:', localId);

      //const timestamp = new Date().toISOString();
      // Convert to UTC+8 (Beijing time)
      const now = new Date();
      const offset = 8 * 60; // UTC+8, in minutes
      const localTime = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
      const timestamp = localTime.toISOString().slice(0, 19).replace('T', ' ');

      const record: Record<string, any> = {
        user_id:         USER_ID,
        task_type:       rawData.type === 'SNAP_GAME' ? 'SNAP' : 'COGED',
        local_timestamp: timestamp,
        n_back_level:    rawData.nBack       ?? null,
        round_number:    rawData.round       ?? null,
        hits:            rawData.matchCount  ?? null,
        misses:          rawData.missCount   ?? null,
        false_alarms:    rawData.wrongCount  ?? null,
        total_match_ops: rawData.matchCount != null && rawData.missCount != null
                           ? rawData.matchCount + rawData.missCount
                           : null,
        coged_iteration: rawData.iteration   ?? null,
        target_n_back:   rawData.targetNBack ?? null,
        offer_amount:    rawData.offerAmount ?? null,
        user_choice:     rawData.choice      ?? null,
        _synced:  false,
        _localId: localId,
      };

      console.log('[StorageManager] record assembled', record);

      const key = `${STORAGE_KEY_PREFIX}${localId}`;
      await AsyncStorage.setItem(key, JSON.stringify(record));
      console.log('[StorageManager] local save successful key=', key);

      // Note: Does not auto-sync here, manual button press triggers it
      StorageManager.syncToServer();  

    } catch (err) {
      console.error('[StorageManager] saveData failed:', err);
    }
  },

  // --------------------------------------------------------------
  // syncToServer()
  // Check network -> Read all unsynchronized records -> Batch POST to backend
  // Can be called manually at any time (e.g., clicking "Upload" button)
  // --------------------------------------------------------------
  async syncToServer(): Promise<{ success: number; failed: number }> {
    const result = { success: 0, failed: 0 };
    try {
      // 1. Check network
      /*
      const netState = await NetInfo.fetch();
      if (!netState.isConnected) {
        console.log('[StorageManager] No network, skipping sync');
        return result;
      }
        */

      // 2. Read all keys pending upload
      const pendingKeys = await getPendingKeys();
      console.log('[StorageManager] Pending keys:', pendingKeys); // ← Added this line
    
      if (pendingKeys.length === 0) {
        console.log('[StorageManager] No data pending sync');
        return result;
      }
      
      console.log(`[StorageManager] Starting sync of ${pendingKeys.length} records`);

      // 3. Upload one by one (can also batch upload, depending on server support)
      for (const key of pendingKeys) {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) continue;

        const record = JSON.parse(raw);

        // Remove local internal fields, only send columns needed by MySQL
        const { _synced, _localId, ...payload } = record;

        try {
          const response = await fetch(`${API_BASE_URL}/api/records`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify(payload),
          });

          if (response.ok) {
            // Upload successful: delete local record
            await AsyncStorage.removeItem(key);
            result.success++;
            console.log(`[StorageManager] Upload successful, deleted local key=${key}`);
          } else {
            // Server returned error: keep locally, retry next time
            result.failed++;
            console.warn(`[StorageManager] Server rejected key=${key}, status code=${response.status}`);
          }
        } catch (uploadErr) {
          result.failed++;
          console.error(`[StorageManager] Upload request failed key=${key}`, JSON.stringify(uploadErr));
          // Added: Print more detailed error
          if (uploadErr instanceof Error) {
            console.error('Error details:', uploadErr.message, uploadErr.stack);
          }
        }
      }

      console.log(`[StorageManager] Sync completed: success=${result.success} failed=${result.failed}`);
    } catch (err) {
      console.error('[StorageManager] syncToServer overall error', err);
    }
    return result;
  },

  // --------------------------------------------------------------
  // getPendingCount()
  // Returns the number of local records pending upload, used for UI display
  // --------------------------------------------------------------
  async getPendingCount(): Promise<number> {
    const keys = await getPendingKeys();
    return keys.length;
  },
};