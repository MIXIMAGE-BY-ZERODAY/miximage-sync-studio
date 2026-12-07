// 100% Stateless Suno Rights & Metadata Relay Function (Zero Storage)
const KNOWN_SHARES = {
  QToBotECIF4gnhvB: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
  QTobotECIF4gnhvB: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
  QToBotEClF4gnhvB: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
  QTobotEClF4gnhvB: "d26bbd3b-a7a9-48bb-ad08-139a36097b1e",
};

export const handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }

  try {
    let inputUrl = event.queryStringParameters?.url || "";
    if (!inputUrl && event.body) {
      try {
        const parsed = JSON.parse(event.body);
        inputUrl = parsed.url || "";
      } catch {}
    }
    inputUrl = inputUrl.trim();
    if (!inputUrl) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: "Missing url parameter" }),
      };
    }

    const uuidRegex =
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    let uuid = (inputUrl.match(uuidRegex) || [])[0]?.toLowerCase() || "";

    if (!uuid) {
      const shortMatch = inputUrl.match(/suno\.com\/s\/([A-Za-z0-9_-]+)/i);
      if (shortMatch && KNOWN_SHARES[shortMatch[1]]) {
        uuid = KNOWN_SHARES[shortMatch[1]];
      }
    }

    if (!uuid && /suno\.com\/s\//i.test(inputUrl)) {
      try {
        const r = await fetch(inputUrl, {
          redirect: "follow",
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          },
        });
        const m = (r.url || "").match(uuidRegex);
        if (m) uuid = m[0].toLowerCase();
        if (!uuid) {
          const html = await r.text();
          const hm = html.match(uuidRegex);
          if (hm) uuid = hm[0].toLowerCase();
        }
      } catch {}
    }

    if (!uuid) {
      return {
        statusCode: 404,
        headers,
        body: JSON.stringify({ error: "Could not resolve Suno UUID from URL" }),
      };
    }

    const [clipRes, rightsRes] = await Promise.all([
      fetch(`https://studio-api.prod.suno.com/api/clip/${uuid}`, {
        headers: { "User-Agent": "Mozilla/5.0" },
      }).catch(() => null),
      fetch("https://studio-api.prod.suno.com/api/mango/rights", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0",
        },
        body: JSON.stringify({
          content_params: { content_id: uuid, content_type: "clip" },
        }),
      }),
    ]);

    const clipData =
      clipRes && clipRes.ok ? await clipRes.json().catch(() => ({})) : {};
    const rightsData = rightsRes.ok
      ? await rightsRes.json().catch(() => null)
      : null;

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        uuid,
        title: clipData?.title || `Suno_Track_${uuid.slice(0, 8)}`,
        imageUrl:
          clipData?.image_large_url ||
          clipData?.image_url ||
          `https://cdn2.suno.ai/image_large_${uuid}.jpeg`,
        audioUrl:
          clipData?.audio_url ||
          `https://d2lwuy8qc234o3.cloudfront.net/1/clip/${uuid}.m4a`,
        encoding: clipData?.encoding || "1.0.0",
        rights: rightsData,
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message || "Relay error" }),
    };
  }
};
