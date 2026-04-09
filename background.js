// TabSage Background Service Worker

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'classifyAndGroup') {
    handleClassifyAndGroup(message.options).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.action === 'getTabInfo') {
    getTabInfo(message.tabId).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (message.action === 'ungroupAll') {
    ungroupAllTabs().then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
});

async function getTabInfo(tabId) {
  const tab = await chrome.tabs.get(tabId);
  return { title: tab.title, url: tab.url };
}

async function ungroupAllTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const tabIds = tabs.map(t => t.id);
  await chrome.tabs.ungroup(tabIds).catch(() => {});
  return { success: true };
}

async function handleClassifyAndGroup(options) {
  const { provider, apiKey, model, mode } = options;

  // Get all tabs in current window
  const tabs = await chrome.tabs.query({ currentWindow: true });
  
  // Filter out chrome:// and extension pages
  const validTabs = tabs.filter(t => 
    t.url && 
    !t.url.startsWith('chrome://') && 
    !t.url.startsWith('chrome-extension://') &&
    !t.url.startsWith('about:') &&
    t.title && 
    t.title !== 'New Tab'
  );

  if (validTabs.length === 0) {
    return { error: 'No valid tabs to organize.' };
  }

  // Build lightweight tab summaries (title + domain only — no full page scrape)
  const tabSummaries = validTabs.map(t => {
    let domain = '';
    try { domain = new URL(t.url).hostname.replace('www.', ''); } catch(e) {}
    return { id: t.id, title: t.title, domain };
  });

  // Ask AI to classify
  let categories;
  try {
    categories = await classifyTabs(tabSummaries, provider, apiKey, model, mode);
  } catch (e) {
    return { error: `AI classification failed: ${e.message}` };
  }

  // Remove existing groups
  try {
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    await chrome.tabs.ungroup(allTabs.map(t => t.id)).catch(() => {});
  } catch(e) {}

  // Group tabs by category
  const groupMap = {};
  for (const [tabId, category] of Object.entries(categories)) {
    if (!groupMap[category]) groupMap[category] = [];
    groupMap[category].push(parseInt(tabId));
  }

  const COLORS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];
  let colorIdx = 0;
  const createdGroups = [];

  for (const [category, tabIds] of Object.entries(groupMap)) {
    if (category === 'Ungrouped' || tabIds.length === 0) continue;
    try {
      const groupId = await chrome.tabs.group({ tabIds });
      await chrome.tabGroups.update(groupId, {
        title: category,
        color: COLORS[colorIdx % COLORS.length],
        collapsed: tabIds.length > 4
      });
      colorIdx++;
      createdGroups.push({ name: category, count: tabIds.length, color: COLORS[(colorIdx-1) % COLORS.length] });
    } catch (e) {
      console.error('Group error:', e);
    }
  }

  return { success: true, groups: createdGroups, totalTabs: validTabs.length };
}

async function classifyTabs(tabs, provider, apiKey, model, mode) {
  const tabList = tabs.map((t, i) => `${i+1}. [ID:${t.id}] "${t.title}" (${t.domain})`).join('\n');

  const prompt = mode === 'highlevel'
    ? `You are a browser tab organizer. Categorize these tabs into broad, high-level buckets that help the user quickly decide what to keep or delete.

TABS:
${tabList}

Use ONLY these high-level bucket names (pick the best fit for each tab):
- "Learning & Study" — tutorials, courses, docs, how-to articles, research, Wikipedia
- "Videos & Entertainment" — entertainment/gaming/vlog videos on YouTube, Netflix, Twitch, podcasts, movies, music
- "Shopping & Products" — Amazon, product pages, price comparisons, car listings, gear research
- "Google Searches" — google.com search result pages, Bing, DuckDuckGo searches
- "Work & Productivity" — work tools, dashboards, Jira, GitHub, Notion, Slack, email
- "News & Current Events" — news sites, blogs, opinion pieces, Reddit threads
- "Social Media" — Twitter/X, LinkedIn, Instagram, Facebook, forums
- "Tools & References" — Stack Overflow, MDN, API docs, calculators, converters
- "Misc" — anything that doesn't clearly fit above

Rules:
- Every tab gets exactly one bucket
- Use the exact bucket names above, nothing else
- IMPORTANT: For YouTube videos, classify by the video's subject matter — not just the platform. A YouTube tutorial on Python → "Learning & Study". A YouTube lecture on machine learning → "Learning & Study". A YouTube coding walkthrough → "Work & Productivity". Only use "Videos & Entertainment" for YouTube videos that are clearly entertainment, gaming, vlogs, or music.
- Keep it ruthless — the goal is to help the user delete entire groups they don't need

Respond ONLY with valid JSON mapping tab ID (number) to bucket name. No explanation, no markdown.
Example: {"123": "Learning & Study", "456": "Shopping & Products", "789": "Misc"}`

    : `You are a smart tab organizer. Analyze these browser tabs and group them into meaningful topic categories.

TABS:
${tabList}

Rules:
- Create 2-8 meaningful groups based on content topics (e.g., "Machine Learning", "JavaScript", "Product Design", "News & Current Events", "Videos & Entertainment", "Tools & References", "Research Papers", etc.)
- Be specific when possible — "React & Frontend" is better than just "Programming"
- Assign every tab to exactly one group
- IMPORTANT: For YouTube videos, classify by the video's subject matter — not just the platform. A YouTube tutorial or lecture belongs in its topic group (e.g., "Machine Learning", "JavaScript"), not in a generic video/entertainment group. Only use "Videos & Entertainment" for YouTube videos that are clearly entertainment, gaming, vlogs, or music.
- If a tab doesn't fit a clear group, use "Reading List"
- Keep group names short (2-4 words max)

Respond ONLY with a valid JSON object mapping tab ID (number) to group name string. No explanation, no markdown, just pure JSON.
Example: {"123": "Machine Learning", "456": "JavaScript", "789": "Reading List"}`;

  if (provider === 'gemini') {
    return await callGemini(prompt, apiKey, model, tabs);
  } else if (provider === 'groq') {
    return await callGroq(prompt, apiKey, model, tabs);
  } else if (provider === 'huggingface') {
    return await callHuggingFace(prompt, apiKey, model, tabs);
  } else {
    throw new Error('Unknown provider: ' + provider);
  }
}

async function callGemini(prompt, apiKey, model, tabs) {
  const modelName = model || 'gemini-1.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
  
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1024 }
    })
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error?.message || `Gemini API error ${resp.status}`);
  }

  const data = await resp.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return parseCategories(text, tabs);
}

async function callGroq(prompt, apiKey, model, tabs) {
  const modelName = model || 'llama3-8b-8192';
  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 1024
    })
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error?.message || `Groq API error ${resp.status}`);
  }

  const data = await resp.json();
  const text = data.choices?.[0]?.message?.content || '';
  return parseCategories(text, tabs);
}

async function callHuggingFace(prompt, apiKey, model, tabs) {
  const modelName = model || 'mistralai/Mixtral-8x7B-Instruct-v0.1';
  const resp = await fetch(`https://api-inference.huggingface.co/models/${modelName}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 1024
    })
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error?.message || `HuggingFace API error ${resp.status}`);
  }

  const data = await resp.json();
  const text = data.choices?.[0]?.message?.content || '';
  return parseCategories(text, tabs);
}

function parseCategories(text, tabs) {
  // Extract JSON from response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    // Fallback: put everything in Reading List
    const fallback = {};
    tabs.forEach(t => { fallback[t.id] = 'Reading List'; });
    return fallback;
  }
  
  try {
    const parsed = JSON.parse(jsonMatch[0]);
    // Validate that all tabs have a category
    const result = {};
    tabs.forEach(t => {
      result[t.id] = parsed[t.id] || parsed[String(t.id)] || 'Reading List';
    });
    return result;
  } catch(e) {
    const fallback = {};
    tabs.forEach(t => { fallback[t.id] = 'Reading List'; });
    return fallback;
  }
}
