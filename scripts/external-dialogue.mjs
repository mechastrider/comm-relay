import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

const [action, character, ...words] = process.argv.slice(2);
const url = new URL(process.env.COMM_RELAY_URL || "http://127.0.0.1:17877");
const token = process.env.COMM_RELAY_TOKEN;
if (
  url.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
) {
  throw new Error("COMM_RELAY_URL must be a local HTTP server");
}
if (
  !token ||
  !["status", "characters", "address"].includes(action) ||
  (action === "address" && (!character || !words.join(" ").trim()))
) {
  console.error(
    "Set COMM_RELAY_TOKEN. Usage: node scripts/external-dialogue.mjs status | characters | address <character_id> <text>",
  );
  process.exit(1);
}
let body;
if (action === "address") {
  const input = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await input.question(
    "Возможны расходы на ИИ и выход ответа в эфир. Введите YES для отправки: ",
  );
  input.close();
  if (answer.trim() !== "YES") process.exit(0);
  const request_id = process.env.COMM_RELAY_REQUEST_ID || randomUUID();
  console.log({ request_id });
  body = JSON.stringify({
    request_id,
    character_id: character,
    text: words.join(" "),
  });
}
const response = await fetch(new URL("/api/external/" + action, url), {
  method: body ? "POST" : "GET",
  headers: {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json",
  },
  redirect: "error",
  signal: AbortSignal.timeout(5000),
  body,
});
console.log(response.status, await response.json());
if (!response.ok) process.exitCode = 1;
