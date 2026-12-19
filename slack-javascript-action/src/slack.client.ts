import * as core from "@actions/core";
import axios from "axios";

export type SlackMessage = {
  ts: string;
  channel: string;
};

// The proxy can disconnect before CONNECT completes, before a socket
// timeout starts. Bound the entire request, including tunnel setup.
const REQUEST_DEADLINE_MS = 30_000;

const post = async (
  method: "chat.postMessage" | "chat.update",
  data: Record<string, unknown>
): Promise<SlackMessage> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_DEADLINE_MS);
  try {
    const response = await axios.post<SlackMessage>(
      `https://slack.com/api/${method}`,
      data,
      {
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${core.getInput("slack-api-token")}`,
        },
      }
    );
    return response.data;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Slack ${method} timed out after 30 seconds`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

const sendMessage = (
  channel: string,
  blocks: any,
  text: string = "",
  thread_ts: string = ""
): Promise<SlackMessage> =>
  post("chat.postMessage", { channel, blocks, text, thread_ts });

const updateMessage = (
  channel: string,
  ts: string,
  blocks: any,
  text: string = ""
): Promise<SlackMessage> => post("chat.update", { channel, ts, blocks, text });

export { sendMessage, updateMessage };
