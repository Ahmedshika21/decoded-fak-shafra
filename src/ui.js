import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TAB_ICONS, UI_ICONS, SOCIAL_ICONS, CITY_SKYLINE_SVG } from './icons.js';
import { createGlobeController } from './globe.js';

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createAppUI({ root, content, router }) {
  const locale = content.meta?.defaultLocale || 'ar';
  const strings = content.meta?.i18n?.[locale] || content.meta.i18n.ar;
  const tabs = content.tabs || [];

  let currentView = null; // 'home' | 'article'
  let activeTabId = null;
  let lastVisitedTabId = null;
  let globeController = null;
  let activePodcastAudio = null;
  let activeVideoModal = null;

  // Flatten topic lookup map
  const topicIndex = new Map();
  tabs.forEach((tab) => {
    (tab.topics || []).forEach((topic) => {
      topicIndex.set(topic.slug, { topic, tab });
    });
  });

  function renderHome(tabId) {
    const validTab = tabs.find((t) => t.id === tabId) || null;
    activeTabId = validTab ? validTab.id : null;
    if (activeTabId) lastVisitedTabId = activeTabId;

    document.body.classList.remove('theme-light');
    document.body.classList.add('theme-dark');
    updateSeoMeta(
      validTab
        ? `${validTab.name} — ${content.meta.brand.name} | ${content.meta.brand.tagline}`
        : `${content.meta.brand.name} — ${content.meta.brand.tagline} | ${content.meta.brand.domain}`,
      validTab ? validTab.description : content.meta.brand.description
    );

    if (currentView !== 'home') {
      cleanupArticleEffects();
      currentView = 'home';

      root.innerHTML = `
        <div class="home-shell">
          <header class="home-topbar" role="banner">
            <div class="brand-lockup">
              <a href="#/" class="brand-link" aria-label="العودة إلى الصفحة الرئيسية Decoded">
                <span class="brand-wordmark">${content.meta.brand.name}</span>
                <span class="brand-tagline">${content.meta.brand.tagline}</span>
              </a>
              <span class="domain-pill">${content.meta.brand.domain}</span>
            </div>

            <div class="topbar-meta">
              <span class="sample-badge" title="يمكن تعديل المحتوى من ملف public/content.json">${content.meta.sampleNotice}</span>
            </div>
          </header>

          <main id="main-content" class="home-stage">
            <section class="globe-viewport" aria-label="الكرة الأرضية التفاعلية">
              <div id="globe-container" class="globe-container"></div>
              <div id="globe-labels" class="globe-labels-layer"></div>
              <div class="globe-hint-pill desktop-only">${strings.scrollHint}</div>
              <div class="globe-hint-pill mobile-only">${strings.mobileHint}</div>
            </section>

            <aside id="glass-panel" class="glass-panel" role="tabpanel" aria-live="polite"></aside>

            <nav class="tab-bar-wrap" aria-label="التبويبات الرئيسية">
              <div id="tab-bar" class="tab-bar" role="tablist">
                ${tabs
                  .map(
                    (tab) => `
                  <button
                    type="button"
                    role="tab"
                    id="tab-${tab.id}"
                    class="tab-btn"
                    data-tab-id="${tab.id}"
                    aria-selected="false"
                  >
                    <span class="tab-glow-ring" aria-hidden="true"></span>
                    <span class="tab-icon" aria-hidden="true">${TAB_ICONS[tab.id] || ''}</span>
                    <span class="tab-label">${tab.name}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            </nav>
          </main>
        </div>
      `;

      const globeContainer = root.querySelector('#globe-container');
      const labelsLayer = root.querySelector('#globe-labels');

      globeController = createGlobeController({
        container: globeContainer,
        labelsLayer,
        tabs,
        onSelectTab: (id) => {
          triggerTabGlow(id);
          router.navigateToHome(id);
        },
        onWheelTab: (dir) => cycleTabByStep(dir)
      });

      bindHomeTabEvents();
    }

    globeController?.setPaused(false);
    globeController?.setActiveTab(activeTabId);
    updateHomeTabStates(validTab);
    renderGlassPanel(validTab);
  }

  function bindHomeTabEvents() {
    const tabButtons = root.querySelectorAll('.tab-btn');
    tabButtons.forEach((btn) => {
      const id = btn.dataset.tabId;

      btn.addEventListener('mouseenter', () => {
        globeController?.setHoveredTab(id);
        triggerTabGlow(id);
      });

      btn.addEventListener('mouseleave', () => {
        globeController?.setHoveredTab(null);
      });

      btn.addEventListener('focus', () => {
        globeController?.setHoveredTab(id);
      });

      btn.addEventListener('blur', () => {
        globeController?.setHoveredTab(null);
      });

      btn.addEventListener('click', () => {
        triggerTabGlow(id);
        if (activeTabId === id) {
          // Clicking active tab re-focuses globe smoothly
          globeController?.setActiveTab(id);
          return;
        }
        router.navigateToHome(id);
      });
    });
  }

  function triggerTabGlow(id) {
    const btn = root.querySelector(`.tab-btn[data-tab-id="${id}"]`);
    if (!btn) return;
    btn.classList.remove('is-flashing');
    // Force reflow to restart flash animation cleanly
    void btn.offsetWidth;
    btn.classList.add('is-flashing');
  }

  function updateHomeTabStates(validTab) {
    const tabButtons = root.querySelectorAll('.tab-btn');
    tabButtons.forEach((btn) => {
      const isSelected = validTab && btn.dataset.tabId === validTab.id;
      btn.classList.toggle('is-active', Boolean(isSelected));
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });
  }

  function renderGlassPanel(tab) {
    const panel = root.querySelector('#glass-panel');
    if (!panel) return;

    const identitiesMarkup = `
      <div class="identities-grid ${tab ? 'is-compact' : 'is-featured'}">
        ${content.identities
          .map(
            (item) => `
          <div class="identity-card">
            <div class="identity-head">
              <span class="identity-icon" aria-hidden="true">${UI_ICONS[item.id] || ''}</span>
              <span class="identity-label">${item.label}</span>
            </div>
            ${!tab ? `<h3 class="identity-title">${item.title}</h3>` : ''}
            <p class="identity-text">${item.text}</p>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    if (!tab) {
      panel.setAttribute('aria-labelledby', 'welcome-heading');
      panel.innerHTML = `
        <div class="panel-inner panel-welcome">
          <span class="panel-badge">${strings.welcomeBadge}</span>
          <h1 id="welcome-heading" class="panel-title">${strings.welcomeTitle}</h1>
          <p class="panel-desc">${strings.welcomeSubtitle}</p>
          ${identitiesMarkup}
          <div class="panel-cta-row">
            <button type="button" class="btn-primary-glow" id="start-explore-btn">
              <span>ابدأ من عن المشروع</span>
              <span class="btn-icon" aria-hidden="true">${UI_ICONS.arrowLeft}</span>
            </button>
          </div>
        </div>
      `;

      const startBtn = panel.querySelector('#start-explore-btn');
      startBtn?.addEventListener('click', () => {
        const firstTab = tabs[0]?.id;
        if (firstTab) {
          triggerTabGlow(firstTab);
          router.navigateToHome(firstTab);
        }
      });

      animatePanelContent(panel, '.identity-card');
      return;
    }

    panel.setAttribute('aria-labelledby', `panel-title-${tab.id}`);
    panel.innerHTML = `
      <div class="panel-inner">
        <div class="panel-top-row">
          <span class="region-chip">${tab.coordinates.region}</span>
          <button type="button" class="panel-close-btn" id="close-tab-btn" aria-label="إغلاق التبويب والعودة للترحيب">
            <span>ترحيب</span>
            <span aria-hidden="true">${UI_ICONS.close}</span>
          </button>
        </div>

        <h2 id="panel-title-${tab.id}" class="panel-title">${tab.name}</h2>
        <p class="panel-subtitle">${tab.subtitle}</p>
        <p class="panel-desc">${tab.description}</p>

        <div class="topics-header">
          <span class="topics-label">${strings.topicsLabel}</span>
          <span class="topics-count">${tab.topics.length}</span>
        </div>

        <div class="topics-list" role="list">
          ${tab.topics
            .map(
              (topic) => `
            <a
              href="#/article/${encodeURIComponent(topic.slug)}"
              class="topic-card"
              role="listitem"
              data-slug="${topic.slug}"
            >
              <div class="topic-meta">
                <span class="topic-type">${topic.type}</span>
                <span class="topic-date">${topic.date}</span>
              </div>
              <h3 class="topic-title">${topic.title}</h3>
              <p class="topic-summary">${topic.summary}</p>
              <span class="topic-more">
                <span>${strings.readMore}</span>
                <span aria-hidden="true">${UI_ICONS.arrowLeft}</span>
              </span>
            </a>
          `
            )
            .join('')}
        </div>

        <div class="panel-identities-section">
          ${identitiesMarkup}
        </div>
      </div>
    `;

    panel.querySelector('#close-tab-btn')?.addEventListener('click', () => {
      router.navigateToHome(null);
    });

    animatePanelContent(panel, '.topic-card');
  }

  function animatePanelContent(panel, itemSelector) {
    const items = panel.querySelectorAll(itemSelector);
    if (!items.length || REDUCED_MOTION()) return;

    gsap.killTweensOf(items);
    gsap.fromTo(
      items,
      {
        opacity: 0,
        y: (idx) => (idx % 2 === 0 ? -24 : 24)
      },
      {
        opacity: 1,
        y: 0,
        duration: 0.55,
        stagger: 0.085,
        ease: 'power3.out',
        clearProps: 'transform'
      }
    );
  }

  function cycleTabByStep(step) {
    if (!tabs.length) return;
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    let nextIdx;
    if (idx === -1) {
      nextIdx = step > 0 ? 0 : tabs.length - 1;
    } else {
      nextIdx = (idx + step + tabs.length) % tabs.length;
    }
    const nextId = tabs[nextIdx].id;
    triggerTabGlow(nextId);
    router.navigateToHome(nextId);
  }

  // ---------------- INTERNAL ARTICLE PAGE ----------------

  function renderArticle(slug) {
    const match = topicIndex.get(slug) || topicIndex.values().next().value;
    if (!match) {
      router.navigateToHome(null);
      return;
    }

    const { topic, tab } = match;
    const returnTabId = lastVisitedTabId || tab.id;
    const returnTab = tabs.find((t) => t.id === returnTabId) || tab;

    // Pause WebGL rendering while on internal light page
    if (globeController) {
      globeController.destroy();
      globeController = null;
    }
    cleanupArticleEffects();
    currentView = 'article';

    document.body.classList.remove('theme-dark');
    document.body.classList.add('theme-light');
    updateSeoMeta(
      `${topic.title} — ${content.meta.brand.name}`,
      topic.summary
    );

    // Build related articles list (all other topics)
    const relatedList = [];
    topicIndex.forEach((entry) => {
      if (entry.topic.slug !== topic.slug) {
        relatedList.push(entry);
      }
    });

    const pollStorageKey = `decoded_poll_${topic.slug}`;
    const savedChoice = localStorage.getItem(pollStorageKey);

    root.innerHTML = `
      <div class="article-shell">
        <header class="article-header" role="banner">
          ${CITY_SKYLINE_SVG}
          <div class="article-header-inner">
            <div class="article-topbar">
              <div class="brand-lockup">
                <a href="#/" class="brand-link">
                  <span class="brand-wordmark">${content.meta.brand.name}</span>
                  <span class="brand-tagline">${content.meta.brand.tagline}</span>
                </a>
                <span class="domain-pill">${content.meta.brand.domain}</span>
                <span class="sample-badge">${content.meta.sampleNotice}</span>
              </div>

              <nav class="article-nav" aria-label="أقسام المنصة">
                ${tabs
                  .map(
                    (t) => `
                  <a
                    href="#/tab/${encodeURIComponent(t.id)}"
                    class="article-nav-link ${t.id === tab.id ? 'is-current' : ''}"
                  >
                    ${t.name}
                  </a>
                `
                  )
                  .join('')}
              </nav>
            </div>

            <div class="article-header-subrow">
              <a href="#/tab/${encodeURIComponent(returnTab.id)}" class="back-tab-btn" id="article-back-btn">
                <span aria-hidden="true">${UI_ICONS.arrowBack}</span>
                <span>${strings.backToTab}: ${returnTab.name}</span>
              </a>

              <nav class="breadcrumb" aria-label="مسار التنقل">
                <a href="#/">الرئيسية</a>
                <span aria-hidden="true">/</span>
                <a href="#/tab/${encodeURIComponent(tab.id)}">${tab.name}</a>
                <span aria-hidden="true">/</span>
                <span aria-current="page">${topic.type}</span>
              </nav>
            </div>
          </div>
        </header>

        <main id="main-content" class="article-main">
          <article class="article-container">
            <!-- Hero Headline with Vertical Turquoise Line -->
            <div class="article-title-block">
              <div class="title-accent-line" aria-hidden="true"></div>
              <div class="title-text-wrap">
                <span class="article-kicker">${tab.name} — ${topic.type}</span>
                <h1 class="article-h1">${topic.title}</h1>
                <p class="article-lead-sub">${topic.summary}</p>
              </div>
            </div>

            <!-- Metadata Bar -->
            <div class="article-meta-bar" aria-label="معلومات المقال">
              <div class="meta-item">
                <span class="meta-icon" aria-hidden="true">${UI_ICONS.author}</span>
                <span class="meta-label">${strings.authorLabel}:</span>
                <strong class="meta-value">${topic.author}</strong>
              </div>
              <div class="meta-item">
                <span class="meta-icon" aria-hidden="true">${UI_ICONS.calendar}</span>
                <span class="meta-label">${strings.dateLabel}:</span>
                <strong class="meta-value">${topic.date}</strong>
              </div>
              <div class="meta-item">
                <span class="meta-icon" aria-hidden="true">${UI_ICONS.clock}</span>
                <span class="meta-label">${strings.readTimeLabel}:</span>
                <strong class="meta-value">${topic.readTime}</strong>
              </div>
              <div class="meta-item">
                <span class="meta-icon" aria-hidden="true">${UI_ICONS.tag}</span>
                <span class="meta-label">${strings.categoryLabel}:</span>
                <strong class="meta-value">${tab.name}</strong>
              </div>
            </div>

            <!-- Wide Rounded Hero Image / Video Trigger -->
            <figure class="article-hero-media">
              <div class="hero-media-frame">
                <img
                  src="${topic.heroImage}"
                  alt="${topic.heroCaption || topic.title}"
                  loading="lazy"
                  decoding="async"
                />
                <div class="hero-media-scrim"></div>
                <button
                  type="button"
                  class="hero-play-btn"
                  id="hero-play-trigger"
                  aria-label="تشغيل الفيديو المرافق: ${topic.videoTitle}"
                >
                  <span class="play-circle" aria-hidden="true">${UI_ICONS.play}</span>
                  <span class="play-meta">
                    <span class="play-title">${topic.videoTitle}</span>
                    <span class="play-duration">${topic.videoDuration}</span>
                  </span>
                </button>
              </div>
              <figcaption class="hero-caption">${topic.heroCaption}</figcaption>
            </figure>

            <!-- Three-Column Editorial Layout -->
            <div class="article-columns">
              <!-- Column 1: Main Article Body -->
              <section class="article-col-main" aria-label="نص الموضوع">
                <p class="article-intro">${topic.intro}</p>

                ${topic.sections
                  .map(
                    (sec) => `
                  <div class="article-section">
                    <h2 class="slanted-heading">
                      <span class="slanted-strip" aria-hidden="true"></span>
                      <span>${sec.heading}</span>
                    </h2>
                    ${sec.paragraphs.map((p) => `<p>${p}</p>`).join('')}
                  </div>
                `
                  )
                  .join('')}

                <blockquote class="article-quote-box">
                  <p class="quote-text">«${topic.quote.text}»</p>
                  <footer class="quote-source">— ${topic.quote.source}</footer>
                </blockquote>
              </section>

              <!-- Column 2: 5 Key Highlights Card -->
              <aside class="article-col-highlights" aria-label="${strings.highlightsTitle}">
                <div class="highlights-card">
                  <div class="card-head-accent">
                    <span class="card-kicker">ملخص بصري</span>
                    <h2>${strings.highlightsTitle}</h2>
                  </div>
                  <ul class="highlights-list">
                    ${topic.highlights
                      .map(
                        (item, idx) => `
                      <li class="highlight-item">
                        <span class="highlight-circle-icon" aria-hidden="true">
                          ${UI_ICONS.highlightIcons[idx % UI_ICONS.highlightIcons.length]}
                        </span>
                        <div class="highlight-body">
                          <strong>${idx + 1}. ${item.title}</strong>
                          <p>${item.detail}</p>
                        </div>
                      </li>
                    `
                      )
                      .join('')}
                  </ul>
                </div>
              </aside>

              <!-- Column 3: Sidebar (Video + Podcast Waveform + Poll) -->
              <aside class="article-col-side" aria-label="وسائط وتفاعل">
                <!-- Video Report Card -->
                <div class="side-widget video-widget">
                  <div class="widget-header">
                    <span class="widget-dot"></span>
                    <h3>${strings.videoCardTitle}</h3>
                  </div>
                  <button type="button" class="side-video-thumb" id="side-video-trigger" aria-label="تشغيل ${topic.videoTitle}">
                    <img src="${topic.heroImage}" alt="${topic.videoTitle}" loading="lazy" />
                    <span class="side-video-overlay">
                      <span class="side-play-icon" aria-hidden="true">${UI_ICONS.play}</span>
                    </span>
                    <span class="video-duration-badge">${topic.videoDuration}</span>
                  </button>
                  <p class="widget-caption">${topic.videoTitle}</p>
                </div>

                <!-- Podcast Waveform Card -->
                <div class="side-widget podcast-widget" id="podcast-widget">
                  <div class="widget-header">
                    <span class="widget-dot is-green"></span>
                    <h3>${strings.podcastCardTitle}</h3>
                  </div>
                  <p class="podcast-title">${topic.podcastTitle}</p>
                  <div class="podcast-player">
                    <button
                      type="button"
                      class="podcast-play-btn"
                      id="podcast-toggle-btn"
                      aria-label="تشغيل أو إيقاف البودكاست"
                      aria-pressed="false"
                    >
                      <span class="podcast-btn-icon">${UI_ICONS.play}</span>
                    </button>
                    <div class="waveform-bars" id="waveform-bars" aria-hidden="true">
                      ${Array.from({ length: 22 })
                        .map((_, i) => {
                          const h = 28 + Math.round(Math.abs(Math.sin(i * 0.72)) * 62);
                          return `<span class="wave-bar" style="--bar-h:${h}%;--bar-delay:${(i * 0.06).toFixed(2)}s"></span>`;
                        })
                        .join('')}
                    </div>
                    <span class="podcast-time" id="podcast-time">${topic.podcastDuration}</span>
                  </div>
                </div>

                <!-- Poll Widget -->
                <div class="side-widget poll-widget" id="poll-widget">
                  <div class="widget-header">
                    <span class="widget-dot"></span>
                    <h3>${strings.pollTitle}</h3>
                  </div>
                  <p class="poll-question">${topic.poll.question}</p>
                  <form id="poll-form" class="poll-form">
                    <div class="poll-options" id="poll-options">
                      ${renderPollOptionsMarkup(topic.poll.options, savedChoice)}
                    </div>
                    ${
                      savedChoice
                        ? `<p class="poll-status-note">${strings.pollVotedText} ${getTotalVotes(topic.poll.options, savedChoice)}</p>`
                        : `<button type="submit" class="poll-submit-btn">${strings.pollVoteBtn}</button>`
                    }
                  </form>
                </div>
              </aside>
            </div>

            <!-- Related Articles Slider -->
            <section class="related-section" aria-label="${strings.relatedTitle}">
              <div class="related-head">
                <h2>${strings.relatedTitle}</h2>
                <div class="slider-controls">
                  <button type="button" class="slider-btn" id="slider-prev" aria-label="السابق">
                    ${UI_ICONS.arrowRight}
                  </button>
                  <button type="button" class="slider-btn" id="slider-next" aria-label="التالي">
                    ${UI_ICONS.arrowLeft}
                  </button>
                </div>
              </div>

              <div class="related-track" id="related-track">
                ${relatedList
                  .map(
                    ({ topic: rel, tab: relTab }) => `
                  <a href="#/article/${encodeURIComponent(rel.slug)}" class="related-card">
                    <div class="related-thumb">
                      <img src="${rel.heroImage}" alt="${rel.title}" loading="lazy" />
                      <span class="related-cat">${relTab.name}</span>
                    </div>
                    <div class="related-body">
                      <span class="related-date">${rel.date}</span>
                      <h3>${rel.title}</h3>
                      <p>${rel.summary}</p>
                    </div>
                  </a>
                `
                  )
                  .join('')}
              </div>
            </section>
          </article>
        </main>

        <footer class="article-footer" role="contentinfo">
          <div class="footer-inner">
            <div class="footer-brand">
              <div class="brand-lockup">
                <span class="brand-wordmark">${content.meta.brand.name}</span>
                <span class="brand-tagline">${content.meta.brand.tagline}</span>
              </div>
              <p class="footer-desc">${content.meta.brand.description}</p>
              <span class="sample-badge">${content.meta.sampleNotice}</span>
            </div>

            <div class="footer-links">
              <h4>أقسام المنصة</h4>
              <ul>
                ${tabs
                  .map(
                    (t) => `<li><a href="#/tab/${encodeURIComponent(t.id)}">${t.name}</a></li>`
                  )
                  .join('')}
              </ul>
            </div>

            <div class="footer-social">
              <h4>تواصل معنا</h4>
              <div class="social-row">
                ${content.socialLinks
                  .map(
                    (s) => `
                  <a href="${s.url}" class="social-btn" aria-label="${s.label}" title="${s.label}">
                    ${SOCIAL_ICONS[s.id] || ''}
                  </a>
                `
                  )
                  .join('')}
              </div>
              <p class="footer-domain">${content.meta.brand.domain} — طلاب ليسانس الإعلام</p>
            </div>
          </div>
        </footer>
      </div>
    `;

    window.scrollTo({ top: 0, behavior: 'auto' });
    bindArticleInteractions(topic, pollStorageKey);
    initArticleScrollAnimations();
  }

  function renderPollOptionsMarkup(options, savedChoice) {
    const total = getTotalVotes(options, savedChoice);
    if (savedChoice) {
      return options
        .map((opt) => {
          const votes = opt.votes + (opt.id === savedChoice ? 1 : 0);
          const pct = total ? Math.round((votes / total) * 100) : 0;
          const chosen = opt.id === savedChoice;
          return `
            <div class="poll-result-row ${chosen ? 'is-chosen' : ''}">
              <div class="poll-result-label">
                <span>${opt.label}</span>
                <strong>${pct}٪</strong>
              </div>
              <div class="poll-bar-track">
                <div class="poll-bar-fill" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    return options
      .map(
        (opt, i) => `
      <label class="poll-option-item">
        <input type="radio" name="pollOption" value="${opt.id}" ${i === 0 ? 'checked' : ''} />
        <span class="poll-radio-ui"></span>
        <span class="poll-option-text">${opt.label}</span>
      </label>
    `
      )
      .join('');
  }

  function getTotalVotes(options, savedChoice) {
    return options.reduce((acc, o) => acc + o.votes, 0) + (savedChoice ? 1 : 0);
  }

  function bindArticleInteractions(topic, pollStorageKey) {
    // Video preview modal triggers
    const openVideo = () => openVideoModal(topic);
    root.querySelector('#hero-play-trigger')?.addEventListener('click', openVideo);
    root.querySelector('#side-video-trigger')?.addEventListener('click', openVideo);

    // Podcast interactive waveform & Web Audio synthesis
    const podBtn = root.querySelector('#podcast-toggle-btn');
    const podWidget = root.querySelector('#podcast-widget');
    const podTime = root.querySelector('#podcast-time');

    if (podBtn && podWidget) {
      let playing = false;
      let timerId = null;
      let elapsedSec = 0;

      const stopPodcast = () => {
        playing = false;
        podWidget.classList.remove('is-playing');
        podBtn.setAttribute('aria-pressed', 'false');
        podBtn.querySelector('.podcast-btn-icon').innerHTML = UI_ICONS.play;
        if (timerId) clearInterval(timerId);
        timerId = null;
        if (activePodcastAudio) {
          activePodcastAudio.stop();
          activePodcastAudio = null;
        }
      };

      podBtn.addEventListener('click', () => {
        if (playing) {
          stopPodcast();
          return;
        }
        playing = true;
        podWidget.classList.add('is-playing');
        podBtn.setAttribute('aria-pressed', 'true');
        podBtn.querySelector('.podcast-btn-icon').innerHTML = UI_ICONS.pause;

        activePodcastAudio = startGentlePodcastDemo();
        timerId = setInterval(() => {
          elapsedSec += 1;
          const m = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
          const s = String(elapsedSec % 60).padStart(2, '0');
          podTime.textContent = `${m}:${s} / ${topic.podcastDuration}`;
        }, 1000);
      });
    }

    // Poll submit
    const pollForm = root.querySelector('#poll-form');
    pollForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const selected = pollForm.querySelector('input[name="pollOption"]:checked');
      if (!selected) return;
      const choice = selected.value;
      localStorage.setItem(pollStorageKey, choice);
      const optionsBox = root.querySelector('#poll-options');
      if (optionsBox) {
        optionsBox.innerHTML = renderPollOptionsMarkup(topic.poll.options, choice);
      }
      const submitBtn = pollForm.querySelector('.poll-submit-btn');
      if (submitBtn) {
        const note = document.createElement('p');
        note.className = 'poll-status-note';
        note.textContent = `${strings.pollVotedText} ${getTotalVotes(topic.poll.options, choice)}`;
        submitBtn.replaceWith(note);
      }
    });

    // Related slider controls (RTL-aware scroll)
    const track = root.querySelector('#related-track');
    const prevBtn = root.querySelector('#slider-prev');
    const nextBtn = root.querySelector('#slider-next');
    if (track && prevBtn && nextBtn) {
      prevBtn.addEventListener('click', () => {
        track.scrollBy({ left: 320, behavior: 'smooth' });
      });
      nextBtn.addEventListener('click', () => {
        track.scrollBy({ left: -320, behavior: 'smooth' });
      });
    }
  }

  function openVideoModal(topic) {
    closeVideoModal();
    const modal = document.createElement('div');
    modal.className = 'video-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', topic.videoTitle);

    modal.innerHTML = `
      <div class="video-modal-box">
        <div class="video-modal-head">
          <div>
            <span class="video-modal-kicker">معاينة الفيديو المرافق</span>
            <h3>${topic.videoTitle}</h3>
          </div>
          <button type="button" class="video-modal-close" aria-label="إغلاق مشغل الفيديو">
            ${UI_ICONS.close}
          </button>
        </div>
        <div class="video-stage">
          <img src="${topic.heroImage}" alt="${topic.videoTitle}" />
          <div class="video-stage-overlay">
            <div class="video-eq-bars" aria-hidden="true">
              <span></span><span></span><span></span><span></span><span></span>
            </div>
            <p class="video-stage-note">عرض مرئي تفاعلي للملخص (${topic.videoDuration}) — محتوى نموذجي</p>
            <div class="video-progress-bar">
              <div class="video-progress-fill"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    modal.querySelector('.video-modal-close')?.addEventListener('click', closeVideoModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeVideoModal();
    });

    document.body.appendChild(modal);
    activeVideoModal = modal;
  }

  function closeVideoModal() {
    if (activeVideoModal) {
      activeVideoModal.remove();
      activeVideoModal = null;
    }
  }

  function initArticleScrollAnimations() {
    if (REDUCED_MOTION()) return;
    const targets = root.querySelectorAll('.article-section, .highlights-card, .side-widget, .related-section');
    targets.forEach((el) => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 22 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            once: true
          }
        }
      );
    });
  }

  function cleanupArticleEffects() {
    closeVideoModal();
    if (activePodcastAudio) {
      activePodcastAudio.stop();
      activePodcastAudio = null;
    }
    ScrollTrigger.getAll().forEach((st) => st.kill());
  }

  // Global keyboard shortcuts (Arrows for tabs, Escape to step back)
  function handleKeyDown(e) {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;

    if (e.key === 'Escape') {
      if (activeVideoModal) {
        closeVideoModal();
        return;
      }
      if (currentView === 'article') {
        const currentSlug = router.getCurrentRoute().slug;
        const match = topicIndex.get(currentSlug);
        const backTab = lastVisitedTabId || match?.tab?.id || null;
        router.navigateToHome(backTab);
        return;
      }
      if (currentView === 'home' && activeTabId) {
        router.navigateToHome(null);
        return;
      }
    }

    if (currentView === 'home') {
      // RTL: ArrowLeft moves to next tab visually, ArrowRight moves to previous
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        cycleTabByStep(1);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        cycleTabByStep(-1);
      }
    }
  }

  window.addEventListener('keydown', handleKeyDown);

  return {
    renderRoute(route) {
      if (route.view === 'article' && route.slug) {
        renderArticle(route.slug);
      } else {
        renderHome(route.tabId);
      }
    },
    destroy() {
      window.removeEventListener('keydown', handleKeyDown);
      cleanupArticleEffects();
      globeController?.destroy();
    }
  };
}

function updateSeoMeta(title, description) {
  document.title = title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && description) metaDesc.setAttribute('content', description);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', title);
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc && description) ogDesc.setAttribute('content', description);
}

/**
 * Subtle ambient chord using Web Audio API when user clicks podcast play.
 * Fails silently if AudioContext is blocked or unsupported.
 */
function startGentlePodcastDemo() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return { stop: () => {} };
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 0.6);
    master.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.value = 196; // G3
    osc2.frequency.value = 293.66; // D4
    osc1.connect(master);
    osc2.connect(master);
    osc1.start();
    osc2.start();

    return {
      stop() {
        try {
          master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
          setTimeout(() => {
            osc1.stop();
            osc2.stop();
            ctx.close();
          }, 260);
        } catch {
          // ignore
        }
      }
    };
  } catch {
    return { stop: () => {} };
  }
}
