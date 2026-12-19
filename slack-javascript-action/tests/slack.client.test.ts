import axios from "axios";
import { sendMessage, updateMessage } from "../src/slack.client";

jest.mock("@actions/core", () => ({ getInput: () => "synthetic" }));

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it.each([
  ["chat.postMessage", () => sendMessage("example", [])],
  ["chat.update", () => updateMessage("example", "1", [])],
] as const)(
  "bounds %s during proxy setup and allows a fresh request",
  async (method, send) => {
    const post = jest.spyOn(axios, "post").mockImplementationOnce(
      (_url, _body, config) =>
        new Promise((_resolve, reject) => {
          config?.signal?.addEventListener?.("abort", () =>
            reject(new Error("canceled"))
          );
        })
    );
    const pending = send();
    jest.advanceTimersByTime(29_999);
    expect(post.mock.calls[0][2]?.signal?.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    await expect(pending).rejects.toThrow(`Slack ${method} timed out`);
    expect(post).toHaveBeenCalledTimes(1);

    const message = { channel: "example", ts: "2" };
    post.mockResolvedValueOnce({ data: message });
    await expect(send()).resolves.toEqual(message);
    expect(post.mock.calls[1][2]?.signal?.aborted).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  }
);

it("clears the deadline on an ordinary failure", async () => {
  const failure = new Error("unavailable");
  jest.spyOn(axios, "post").mockRejectedValueOnce(failure);
  await expect(sendMessage("example", [])).rejects.toBe(failure);
  expect(jest.getTimerCount()).toBe(0);
});
