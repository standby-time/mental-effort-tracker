import { storageService } from "./storageService";
import { uploadExperimentData } from "../api";

export const uploadBatch = async () => {
  try {
    await storageService.syncQueue();
    console.log("UPLOAD CONTROLLER SYNC DONE");
  } catch (err) {
    console.log("UPLOAD FAILED:", err);
  }
};