---
name: adsense-news-blogger
description: >-
  Generate high-quality, SEO-optimized, and Google AdSense-compliant blog posts covering trending
  national and international current events. Use whenever the user asks to write blog posts about
  current events, breaking news, trending topics, monetization-ready articles, or AdSense-safe news
  commentary. Make sure to use this skill whenever the user mentions creating blog content, country news,
  monetized blogs, or current event analysis.
---

# AdSense News Blogger Skill

This skill guides the end-to-end workflow for writing high-ranking, engaging, and fully Google AdSense-compliant blog posts on trending national current events across any country and topic (politics, economy, technology, infrastructure, culture, public interest).

Every post produced must strictly adhere to **Google Publisher Policies**, **Google Search Essentials (Helpful Content)**, and modern SEO architecture to ensure ad monetization safety and sustainable search engine traffic.

---

## The 6-Phase Workflow

```
[Phase 1: Topic & Trend Discovery]
       │
       ▼
[Phase 2: AdSense Policy Pre-Screening]
       │
       ▼
[Phase 3: Deep Fact Gathering & Synthesis]
       │
       ▼
[Phase 4: High-Value Article Drafting]
       │
       ▼
[Phase 5: Ad Placement & Layout Formatting]
       │
       ▼
[Phase 6: Compliance Validation & SEO Finalization]
```

---

## Phase 1: Topic & Trend Discovery

1. **Identify Target Country**:
   - Check if the user specified a country or region (e.g., Nepal, USA, India, UK, etc.).
   - If no country is specified, infer from local context or prompt the user, or search for globally significant national developments.
2. **Search for Current & Trending Events**:
   - Use the `search_web` tool to find active, verified news developments occurring within the past 24-72 hours.
   - Look for topics with high public search volume and civic or economic interest:
     - Policy/legislative decisions or government announcements
     - Major economic developments, budget releases, inflation reports
     - Significant infrastructure projects or technological rollouts
     - Major cultural, sporting, or scientific milestones
3. **Select a Topic with Explanatory Value**:
   - Pick topics where readers seek *understanding*, context, timeline, and impact—not just raw 2-sentence flash alerts.

---

## Phase 2: AdSense Policy Pre-Screening

Before writing a single word, verify the topic against [references/adsense_policy_checklist.md](file:///Volumes/KINGSTON/agtest/.agents/skills/adsense-news-blogger/references/adsense_policy_checklist.md).

> [!IMPORTANT]
> **Strict Policy Boundaries**:
> - **NEVER Monetize Tragedy**: Avoid sensationalizing fatal accidents, mass violence, suicides, gruesome crime, or personal bereavement.
> - **NEVER Publish Defamatory or Unverified Claims**: Do not publish unsubstantiated rumors or personal attacks.
> - **NEVER Violate Copyright**: Do not copy or scrape news articles from mainstream publishers. Always synthesize in original words.
> - **Health/Financial Advice (YMYL)**: If covering health or economic policy, cite official health agencies or national banks; do not give speculative medical or investment advice.

If a trending event involves severe violence or tragedy, pivot to the constructive policy response, economic reconstruction, or official systemic reforms, or choose an alternative trending topic.

---

## Phase 3: Deep Fact Gathering & Synthesis

1. **Multi-Source Sourcing**:
   - Query at least 2 to 3 credible news outlets or official government bulletins to confirm key dates, names, official statements, and verifiable figures.
2. **Extract Essential Components**:
   - **The Lead**: What exactly happened today/this week?
   - **The Timeline**: What led up to this moment?
   - **The Stakeholders**: Who is involved? (Government, opposition, business sector, citizens)
   - **The Impact**: How does this impact daily life, taxes, jobs, or international standing?
   - **The Outlook**: What are the next dates, voting sessions, or milestones?

---

## Phase 4: High-Value Article Drafting

Write substantive, engaging, and clear prose that avoids "thin content" penalties:

- **Target Word Count**: 800 to 1,500+ words.
- **Structure**: Follow [references/seo_article_template.md](file:///Volumes/KINGSTON/agtest/.agents/skills/adsense-news-blogger/references/seo_article_template.md).
- **Core Sections to Include**:
  1. **Catchy, Truthful Title (H1)**: Informative, keyword-rich, zero deceptive clickbait.
  2. **Executive Summary Callout**: 2-3 sentence overview highlighting the key takeaway.
  3. **What Happened (H2)**: The verified facts and recent developments.
  4. **Key Timeline / Core Details (H2)**: Bulleted dates or essential breakdown.
  5. **Background Context (H2)**: Historical context and why this matters now.
  6. **Impact & Reactions (H2)**: Multi-stakeholder perspectives (public, business, officials).
  7. **Looking Ahead / What's Next (H2)**: Future milestones and decisions.
  8. **Frequently Asked Questions (H2)**: 3-4 schema-friendly Q&As answering high-intent search queries.
  9. **Sources & References**: List of reputable news sources consulted.

---

## Phase 5: Ad Placement & Layout Formatting

Optimize the article for AdSense revenue without overwhelming the reader:
- Insert standard ad placeholder comments at natural reading breaks:
  - `<!-- Ad Placement: In-Article Slot 1 (After Overview) -->`
  - `<!-- Ad Placement: In-Article Slot 2 (Mid-Article Context) -->`
  - `<!-- Ad Placement: In-Article Slot 3 (Pre-Conclusion) -->`
- Keep ad markers spaced at least 250 - 300 words apart.
- Ensure paragraphs are concise (2 to 4 sentences each) for mobile readability.

---

## Phase 6: Compliance Validation & SEO Finalization

1. **Frontmatter Check**:
   Ensure complete YAML frontmatter:
   ```yaml
   ---
   title: "..."
   meta_description: "..." # 140-160 characters
   slug: "..."
   focus_keyword: "..."
   secondary_keywords: [...]
   category: "..."
   tags: [...]
   target_country: "..."
   date: "YYYY-MM-DD"
   ---
   ```
2. **Automated Verification**:
   Run the bundled deterministic verification script:
   ```bash
   python .agents/skills/adsense-news-blogger/scripts/verify_adsense_compliance.py <path-to-article.md>
   ```
   Fix any flagged warnings or policy issues immediately.

---

## Resources Reference

- **Policy Guidelines**: [references/adsense_policy_checklist.md](file:///Volumes/KINGSTON/agtest/.agents/skills/adsense-news-blogger/references/adsense_policy_checklist.md)
- **Article Template**: [references/seo_article_template.md](file:///Volumes/KINGSTON/agtest/.agents/skills/adsense-news-blogger/references/seo_article_template.md)
- **Validation Script**: [scripts/verify_adsense_compliance.py](file:///Volumes/KINGSTON/agtest/.agents/skills/adsense-news-blogger/scripts/verify_adsense_compliance.py)
