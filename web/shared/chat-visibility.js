export async function setChatHidden(account, hidden) {
  const response = await fetch("/api/chat-visibility/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      platform: account.platform,
      user_id: account.user_id,
      name: account.display_name || account.username || account.name,
      hidden,
    }),
  });
  if (!response.ok)
    throw new Error((await response.json()).error || response.statusText);
}
