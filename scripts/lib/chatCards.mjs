// One look for every GitHub Actions post to Google Chat: a cardsV2 card with
// "The SHED <version>" in the header, a status icon, a coloured status line,
// key facts as rows, long lists collapsed, and buttons. Release posts share a
// Chat thread (threadKey release-<version>), so a release reads as one story:
// the merged pull requests, then a reply per deploy. Successes reply in that
// thread; failures and warnings start their own message so they stand out.
// scripts/chat-notify.mjs samples prints one of each (chatSamples.mjs).

const ICONS = "https://www.gstatic.com/images/icons/material/system/2x";

export const STATUS = {
  success: { color: "#188038", emoji: "✅", icon: `${ICONS}/check_circle_googgreen_48dp.png` },
  failure: { color: "#d93025", emoji: "❌", icon: `${ICONS}/error_red_48dp.png` },
  warning: { color: "#e37400", emoji: "⚠️", icon: `${ICONS}/warning_amber_48dp.png` },
  info: { color: "#1a73e8", emoji: "ℹ️", icon: `${ICONS}/info_googblue_48dp.png` },
};

// Chat takes 32,000 bytes a message; these keep a card far below that.
const TEXT_LIMIT = 400;
const FALLBACK_LIMIT = 300;
const LIST_LIMIT = 15;
const LIST_SHOWN = 3;
const BUTTON_LIMIT = 6;
export const MESSAGE_LIMIT = 30_000;

const APP_NAME = "The SHED";

export const clip = (text, limit = TEXT_LIMIT) => {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
};

const html = (text) =>
  String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

// Card text is Chat's HTML subset: plain text goes through text(), links
// through link(), and the two are joined as already-escaped strings.
export const text = (value, limit) => html(clip(value, limit));

export const link = (url, label) => (url ? `<a href="${html(url)}">${text(label)}</a>` : text(label));

export const shortSha = (sha) => String(sha ?? "").slice(0, 7);

export const releaseThreadKey = (version) => `release-${version}`;

const fact = ({ label, value, bottom, url }) => ({
  decoratedText: {
    topLabel: text(label, 60),
    text: value,
    ...(bottom ? { bottomLabel: text(bottom, 120) } : {}),
    wrapText: true,
    ...(url ? { onClick: { openLink: { url } } } : {}),
  },
});

const statusLine = (status, label, detail) => ({
  decoratedText: {
    text: `<font color="${STATUS[status].color}"><b>${text(label, 80)}</b></font>${detail ? ` · ${text(detail, 200)}` : ""}`,
    wrapText: true,
  },
});

const listSection = ({ label, items }) => {
  const shown = items.slice(0, LIST_LIMIT);
  const widgets = shown.map((item) =>
    typeof item === "string" ? { decoratedText: { text: item, wrapText: true } } : fact(item)
  );
  if (items.length > shown.length) {
    widgets.push({ decoratedText: { text: `<i>and ${items.length - shown.length} more</i>` } });
  }
  return {
    header: text(label, 60),
    ...(widgets.length > LIST_SHOWN ? { collapsible: true, uncollapsibleWidgetsCount: LIST_SHOWN } : {}),
    widgets,
  };
};

// facts: [{ label, value (card HTML: use text()/link()), bottom?, url? }]
// list: { label, items: [card HTML string | fact] }, shown three at a time
// buttons: [{ text, url }]; ones without a url are left out
// thread: the Chat thread a success or info post replies in (failures and
// warnings post on their own, so they aren't hidden in a thread)
// Returns { message, threadKey } for postToChat.
export const chatCard = ({
  id,
  version,
  subtitle,
  status,
  label,
  detail,
  facts = [],
  list,
  note,
  buttons = [],
  fallback,
  thread,
}) => {
  if (!STATUS[status]) throw new Error(`Unknown Chat card status ${status}.`);
  const title = version ? `${APP_NAME} ${version}` : APP_NAME;
  const linked = buttons.filter((button) => button.url).slice(0, BUTTON_LIMIT);
  const sections = [
    {
      widgets: [
        statusLine(status, label, detail),
        ...facts.filter((row) => row && row.value).map(fact),
        ...(note ? [{ textParagraph: { text: `<i>${text(note)}</i>` } }] : []),
      ],
    },
    ...(list && list.items.length > 0 ? [listSection(list)] : []),
    ...(linked.length > 0
      ? [
          {
            widgets: [
              {
                buttonList: {
                  buttons: linked.map((button) => ({
                    text: clip(button.text, 40),
                    onClick: { openLink: { url: button.url } },
                  })),
                },
              },
            ],
          },
        ]
      : []),
  ];
  const message = {
    fallbackText: clip(`${STATUS[status].emoji} ${title} ${fallback ?? `${label}${detail ? `: ${detail}` : ""}`}`, FALLBACK_LIMIT),
    cardsV2: [
      {
        cardId: id,
        card: {
          header: {
            title: text(title, 80),
            subtitle: text(subtitle, 120),
            imageUrl: STATUS[status].icon,
            imageType: "CIRCLE",
            imageAltText: status,
          },
          sections,
        },
      },
    ],
  };
  const threadKey = thread && (status === "success" || status === "info") ? thread : undefined;
  return { message: JSON.stringify(message).length > MESSAGE_LIMIT ? textOnly(message) : message, threadKey };
};

// The plain-text version Chat shows when it can't take the card.
export const textOnly = (message) => ({ text: message.fallbackText ?? message.text ?? APP_NAME });

// threadKey groups a release's posts; REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD
// starts the thread when it's the first post with that key.
export const webhookUrl = (base, threadKey) => {
  const url = new URL(base);
  if (threadKey) {
    url.searchParams.set("threadKey", threadKey);
    url.searchParams.set("messageReplyOption", "REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD");
  }
  return url.toString();
};

const errorText = async (response) => {
  try {
    const body = await response.json();
    return `HTTP ${response.status}${body?.error?.message ? ` ${clip(body.error.message, 200)}` : ""}`;
  } catch {
    return `HTTP ${response.status}`;
  }
};

// Posts a message, and its plain text if Chat refuses the card. Never prints
// the webhook URL (its key and token are the secret). dryRun prints the
// message instead. Returns "cards", "text", "skipped", "printed" or "failed".
export const postToChat = async ({
  post: { message, threadKey },
  url = process.env.GOOGLE_CHAT_WEBHOOK_URL,
  dryRun = false,
  what = "the message",
  fetchImpl = fetch,
  log = console.log,
}) => {
  if (dryRun) {
    log(JSON.stringify({ threadKey: threadKey ?? null, message }, null, 2));
    return "printed";
  }
  const base = String(url ?? "").replace(/\s+/g, "");
  if (!base) {
    log("GOOGLE_CHAT_WEBHOOK_URL is not set, so no Google Chat message was sent.");
    return "skipped";
  }
  const send = (body) =>
    fetchImpl(webhookUrl(base, threadKey), {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  try {
    const response = await send(message);
    if (response.ok) return "cards";
    const reason = await errorText(response);
    if (!message.cardsV2 || response.status === 429 || response.status >= 500) throw new Error(reason);
    log(`::warning::Google Chat refused the card for ${what} (${reason}), so it was sent as text.`);
    const retry = await send(textOnly(message));
    if (retry.ok) return "text";
    throw new Error(await errorText(retry));
  } catch (error) {
    log(`::warning::Couldn't post ${what} to Google Chat: ${error instanceof Error ? error.message : String(error)}`);
    return "failed";
  }
};
