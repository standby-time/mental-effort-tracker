const BASE_URL = "http://192.168.0.69:5000";

export const uploadExperimentData = async (payload: any) => {
  // --- 新加的调试信息 ---
  console.log("【API 检查】准备发送给后端的数据量:", payload.records?.length);
  console.log("【API 检查】Payload 完整内容:", JSON.stringify(payload));
  // --------------------

  const res = await fetch(`${BASE_URL}/upload`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  return await res.json();
};