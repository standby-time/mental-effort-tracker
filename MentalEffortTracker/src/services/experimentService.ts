import { storageService } from "./storageService";
import { uploadExperimentData } from "../api";

export const uploadBatch = async () => {
  try {
    // 只做一件事：触发同步
    await storageService.syncQueue();

    console.log("Sync triggered!");
  } catch (err) {
    console.log("Batch upload failed:", err);
  }
};