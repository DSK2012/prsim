# Prism — AI Tab Organizer

A Manifest V3 Chrome extension that uses AI to automatically group your open tabs into meaningful categories. Supports Gemini, Groq, and HuggingFace as AI providers — bring your own API key.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-brightgreen)
![License](https://img.shields.io/badge/License-MIT-purple)

---

## Why Prism?

A prism takes a single beam of light and refracts it into a spectrum of distinct, ordered colors. That's exactly what this extension does — feed it a chaotic pile of open tabs and it separates them into a clean, color-coded structure. One input, many meaningful outputs. The name felt too accurate not to use.

---

## Features

- **AI-powered grouping** — reads tab titles and domains, sends them to your chosen AI model, creates native Chrome Tab Groups from the response
- **Two grouping modes**
  - *Specific topics* — fine-grained groups like "Machine Learning", "React & Frontend", "Research Papers"
  - *High-level* — broad triage buckets: "Learning & Study", "Shopping & Products", "Work & Productivity", etc.
- **Smart YouTube handling** — YouTube videos are classified by their content, not just the platform (a Python tutorial stays in "Learning & Study", not "Entertainment")
- **Three AI providers** — Gemini, Groq, HuggingFace; each with a free tier option
- **Flexible model input** — type any model ID directly, or pick from presets; not limited to a fixed list
- **Ungroup** — one-click to clear all tab groups
- **Conflict detection** — warns you before replacing existing groups

---

## Screenshots

> Add screenshots here once the extension is loaded in Chrome.

---

## Installation

TabSage is not published on the Chrome Web Store. Load it manually as an unpacked extension:

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (toggle in the top-right corner)
4. Click **Load unpacked**
5. Select the root folder of this repository (the one containing `manifest.json`)
6. The TabSage icon will appear in your Chrome toolbar

---

## Setup

1. Click the TabSage icon in your toolbar
2. Click the settings gear (top-right)
3. Choose an AI provider and paste your API key
4. Select a model — or type any model ID you want to use
5. Click **Save Settings**

### Getting a free API key

| Provider | Free Tier | Link |
|---|---|---|
| Gemini | Yes — generous free quota | https://aistudio.google.com/app/apikey |
| Groq | Yes — fast inference | https://console.groq.com/keys |
| HuggingFace | Yes — Inference API | https://huggingface.co/settings/tokens |

---

## Usage

1. Open the popup
2. Choose a grouping style: **Specific topics** or **High-level**
3. Click **Organize with AI**
4. If existing groups are present, confirm whether to replace them
5. Tabs are grouped automatically — groups are color-coded and collapsed when large

To undo, click **Clear all groups**.

---

## Project Structure

```
tab-sage/
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── background.js     # Service worker — AI calls, tab grouping logic
├── manifest.json     # MV3 config, permissions
├── popup.html        # Extension UI
├── popup.css         # Styles
├── popup.js          # UI logic, settings, state
├── .gitignore
├── LICENSE
└── README.md
```

---

## Tech Stack

- **Chrome Extensions Manifest V3** — service worker architecture
- **Vanilla JS** — no build step, no dependencies
- **Chrome APIs** — `tabs`, `tabGroups`, `storage`, `scripting`
- **AI providers** — Gemini API, Groq API, HuggingFace Inference API

---

## Privacy

TabSage only reads tab **titles** and **domains** — no page content, no cookies, no browsing history beyond what's visible in the tab bar. That data is sent to whichever AI provider you configure, using your own API key.

---

## License

MIT — see [LICENSE](LICENSE)
