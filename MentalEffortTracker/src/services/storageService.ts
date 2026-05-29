import AsyncStorage from '@react-native-async-storage/async-storage';
import { uploadExperimentData } from '../api';

export const KEY = "EXPERIMENT_LOCAL_DATA";
export const SYNC_LOCK_KEY = "SYNC_LOCK";

export const storageService = {

  // =========================
  // 1. 写入数据
  // =========================
  async saveData(record: any) {
    console.log("--- [DEBUG] 开始保存数据 ---");
    console.log("1. 接收到的原始记录:", record);

    const raw = await AsyncStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : [];

    const newData = {
      ...record,
      local_timestamp: new Date().toISOString(),
      uploaded: false,
      retryCount: 0
    };

    data.push(newData);

    console.log("2. 准备存入 AsyncStorage 的完整列表长度:", data.length);
    console.log("3. 本次新增的对象详情:", JSON.stringify(newData, null, 2));

    await AsyncStorage.setItem(KEY, JSON.stringify(data));
    console.log("--- [DEBUG] 保存成功 ---");
  },


  // =========================
  // 2. 核心：生产级同步队列
  // =========================
  async syncQueue() {
    try {
      // -------- 防并发锁（非常关键）--------
      const lock = await AsyncStorage.getItem(SYNC_LOCK_KEY);
      if (lock === "1") {
        console.log("syncQueue already running, skip");
        return;
      }
      await AsyncStorage.setItem(SYNC_LOCK_KEY, "1");

      const raw = await AsyncStorage.getItem(KEY);
      const data = raw ? JSON.parse(raw) : [];

      const pending = data.filter((i: any) => !i.uploaded);

      if (pending.length === 0) {
        console.log("No data to sync");
        return;
      }

      const batchSize = 6;

      for (let i = 0; i < pending.length; i += batchSize) {

        const batch = pending.slice(i, i + batchSize);

        const payload = {
          user_id: "U001",
          batch_id: `batch_${Date.now()}_${i}`,
          records: batch
        };

        try {
          // -------- 上传 --------
          await uploadExperimentData(payload);

          // -------- 成功后标记 --------
          const batchSet = new Set(batch.map((b: any) => b.local_timestamp));

          for (let item of data) {
            if (batchSet.has(item.local_timestamp)) {
              item.uploaded = true;
            }
          }

        } catch (err) {
          console.log("batch upload failed:", err);

          // 失败策略：增加重试计数
          for (let item of batch) {
            item.retryCount = (item.retryCount || 0) + 1;
          }
        }
      }

      await AsyncStorage.setItem(KEY, JSON.stringify(data));

      console.log("SYNC COMPLETED");

    } catch (err) {
      console.log("syncQueue error:", err);

    } finally {
      // -------- 释放锁 --------
      await AsyncStorage.removeItem(SYNC_LOCK_KEY);
    }
  },

  // =========================
  // 3. App启动补偿同步
  // =========================
  async initSync() {
    await this.syncQueue();
  },

  // =========================
  // 4. 调试清空
  // =========================
  async clear() {
    await AsyncStorage.removeItem(KEY);
  }
};