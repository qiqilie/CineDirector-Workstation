
/**
 * Service for interacting with the Sora-2 Video API.
 */

const baseUrl = 'https://ai.t8star.cn';

export async function submitVideoTask(prompt: string, apiKey: string, aspectRatio: string = "16:9", duration: string = "10"): Promise<string> {
  const headers = new Headers();
  headers.append("Authorization", `Bearer ${apiKey}`);
  headers.append("Content-Type", "application/json");

  const raw = JSON.stringify({
    "prompt": prompt,
    "model": "sora-2",
    "aspect_ratio": aspectRatio,
    "hd": false,
    "duration": duration
  });

  const response = await fetch(baseUrl + "/v2/videos/generations", {
    method: 'POST',
    headers: headers,
    body: raw,
    redirect: 'follow'
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to submit video task: ${errorText}`);
  }

  const result = await response.json();
  return result.task_id;
}

export async function pollVideoStatus(taskId: string, apiKey: string): Promise<any> {
  const headers = new Headers();
  headers.append("Authorization", `Bearer ${apiKey}`);

  const response = await fetch(baseUrl + `/v2/videos/generations/${taskId}`, {
    method: 'GET',
    headers: headers,
    redirect: 'follow'
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to query task status: ${errorText}`);
  }

  return await response.json();
}
