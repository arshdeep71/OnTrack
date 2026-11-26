import React, { useEffect, useState } from 'react';
import parse, { domToReact } from 'html-react-parser';

const navigationMenus = {
  Features: [
    { title: 'PLAN & TRACK', items: ['Projects', 'Tasks and boards', 'Milestones and timelines'] },
    { title: 'MONITOR', items: ['Project health', 'Budget and expenses', 'Risks and issues'] },
    { title: 'REPORT', items: ['Portfolio overview', 'Earned value', 'Reports and exports'] },
  ],
  Solutions: [
    { title: 'TEAMS', items: ['Marketing', 'Engineering', 'Design', 'Operations', 'IT'] },
    { title: 'USE CASES', items: ['Getting started', 'Planning', 'Campaign Management', 'Agile Project Management', 'Program Management'] },
    { title: 'COMPANY SIZE', items: ['Enterprise'] },
  ],
  Guides: [
    { title: 'GET STARTED', items: ['Create a project', 'Plan milestones', 'Invite your team'] },
    { title: 'PROJECT DELIVERY', items: ['Use a Kanban board', 'Track a project timeline', 'Manage project risks'] },
    { title: 'INSIGHTS', items: ['Understand project health', 'Read an EVM dashboard'] },
  ],
  Templates: [
    { title: 'POPULAR', items: ['Software delivery', 'Construction', 'Research'] },
    { title: 'BY WORKFLOW', items: ['Project plan', 'Sprint backlog', 'Risk register'] },
    { title: 'START WITH', items: ['Blank project'] },
  ],
};

/* React renders the captured Jira page markup. Its original scripts are excluded. */
export default function JiraCapture() {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [openMenu, setOpenMenu] = useState('');

  useEffect(() => {
    let active = true;
    const originalHtml = [...document.documentElement.attributes].map(({ name, value }) => [name, value]);
    const originalBody = [...document.body.attributes].map(({ name, value }) => [name, value]);
    fetch('/jira-reference.html')
      .then((response) => {
        if (!response.ok) throw new Error(`Page request failed (${response.status})`);
        return response.text();
      })
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const makeMark = () => {
          const mark = doc.createElement('span');
          mark.className = 'ontrack-logo-mark';
          mark.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 18V7h6l4 4h2" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="1.7" fill="white"/><path d="m14.5 15 2 2 3.5-4" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
          mark.setAttribute('role', 'img');
          mark.setAttribute('aria-label', 'OnTrack logo');
          return mark;
        };
        const globalLogo = doc.querySelector('a[aria-label="Atlassian logo"]');
        if (globalLogo) {
          globalLogo.replaceChildren(makeMark());
          globalLogo.setAttribute('aria-label', 'OnTrack home');
        }
        const productLogo = doc.querySelector('a.navigation-bar-logo-link');
        if (productLogo) {
          productLogo.replaceChildren(makeMark());
          const word = doc.createElement('span');
          word.className = 'ontrack-wordmark';
          word.textContent = 'OnTrack';
          productLogo.appendChild(word);
          productLogo.setAttribute('href', '/');
          productLogo.setAttribute('aria-label', 'OnTrack');
          productLogo.removeAttribute('data-product-key');
          productLogo.removeAttribute('data-label');
        }
        doc.querySelectorAll('a').forEach((link) => {
          const label = `${link.textContent || ''} ${link.getAttribute('aria-label') || ''}`.trim();
          if (/\b(sign in|log in)\b/i.test(label)) {
            link.setAttribute('href', '/login');
            link.removeAttribute('target');
          } else if (/\b(get it free|sign up|create account)\b/i.test(label)) {
            link.setAttribute('href', '/login?mode=register');
            link.removeAttribute('target');
          }
        });
        const navList = doc.querySelector('ul.glob-nav-links-container-ul');
        const featureLink = navList?.querySelector('a[aria-label="Features"]');
        const featureItem = featureLink?.closest('li');
        if (navList && featureItem) {
          navList.style.display = 'flex';
          navList.style.alignItems = 'center';
          navList.style.gap = '34px';
          navList.style.gridTemplateColumns = 'none';
          navList.querySelectorAll(':scope > li').forEach((item) => { if (item !== featureItem) item.remove(); });
          navList.querySelector('[data-testid="moreOrLess-button"]')?.remove();
          const addNavItem = (label, dropdown = true) => {
            const item = featureItem.cloneNode(true);
            const link = item.querySelector('a');
            const textWalker = doc.createTreeWalker(link, NodeFilter.SHOW_TEXT);
            const firstText = textWalker.nextNode();
            if (firstText) firstText.nodeValue = label;
            link.setAttribute('aria-label', label);
            link.setAttribute('data-label', label);
            link.setAttribute('href', '#');
            link.setAttribute('aria-expanded', 'false');
            link.setAttribute('data-product-key', 'ontrack');
            if (!dropdown) {
              link.removeAttribute('aria-haspopup');
              link.removeAttribute('aria-expanded');
              link.querySelector('.chevron-icon')?.remove();
            }
            navList.appendChild(item);
          };
          addNavItem('Solutions');
          addNavItem('Guides', false);
          addNavItem('Templates');
          const pricingItem = featureItem.cloneNode(true);
          const pricingLink = pricingItem.querySelector('a');
          const pricingText = doc.createTreeWalker(pricingLink, NodeFilter.SHOW_TEXT).nextNode();
          if (pricingText) pricingText.nodeValue = 'Pricing';
          pricingLink.setAttribute('aria-label', 'Pricing');
          pricingLink.setAttribute('href', '/login?mode=register');
          pricingLink.removeAttribute('aria-haspopup');
          pricingLink.removeAttribute('aria-expanded');
          pricingLink.querySelector('.chevron-icon')?.remove();
          navList.appendChild(pricingItem);
        }
        const heroVideo = doc.querySelector('video');
        if (heroVideo) {
          heroVideo.style.display = 'block';
          const source = heroVideo.querySelector('source');
          if (source) {
            source.dataset.src = '/ontrack-hero-branded.mp4';
            source.removeAttribute('src');
            source.type = 'video/mp4';
          }
          heroVideo.removeAttribute('poster');
          heroVideo.removeAttribute('aria-hidden');
          heroVideo.setAttribute('aria-label', 'OnTrack product overview');
          heroVideo.setAttribute('muted', '');
          heroVideo.setAttribute('loop', '');
          heroVideo.setAttribute('playsinline', '');
          heroVideo.setAttribute('preload', 'none');
          heroVideo.classList.add('ontrack-hero-video');
          heroVideo.parentElement?.classList.add('ontrack-video-frame');
          heroVideo.parentElement?.parentElement?.classList.add('ontrack-video-shell');
          heroVideo.removeAttribute('controls');
          heroVideo.muted = true;
          heroVideo.loop = true;
          heroVideo.autoplay = false;
          heroVideo.controls = false;
        }
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        let textNode;
        while ((textNode = walker.nextNode())) {
          textNode.nodeValue = textNode.nodeValue.replace(/Atlassian|Jira/gi, 'OnTrack');
        }
        doc.querySelectorAll('[alt], [title], [aria-label], [placeholder]').forEach((node) => {
          for (const attr of ['alt', 'title', 'aria-label', 'placeholder']) {
            const value = node.getAttribute(attr);
            if (value) node.setAttribute(attr, value.replace(/Atlassian|Jira/gi, 'OnTrack'));
          }
        });
        doc.querySelectorAll('[inert=""], [fetchpriority]').forEach((node) => {
          node.removeAttribute('inert');
          node.removeAttribute('fetchpriority');
        });
        doc.querySelector('[data-uniform-container-id="wae-ai-native-jira-customer-testimonials"]')?.remove();
        doc.querySelectorAll('script').forEach((node) => node.remove());
        document.title = 'OnTrack | Project Control Center';
        for (const attribute of [...document.documentElement.attributes]) document.documentElement.removeAttribute(attribute.name);
        for (const attribute of [...document.body.attributes]) document.body.removeAttribute(attribute.name);
        Array.from(doc.documentElement.attributes).forEach(({ name, value }) => document.documentElement.setAttribute(name, value));
        Array.from(doc.body.attributes).forEach(({ name, value }) => document.body.setAttribute(name, value));
        document.documentElement.dataset.reactPage = 'captured';
        doc.querySelectorAll('style').forEach((node) => {
          const style = document.createElement('style');
          style.dataset.jiraCapture = 'true';
          style.textContent = node.textContent;
          document.head.appendChild(style);
        });
        doc.querySelectorAll('link[rel~="stylesheet"]').forEach((node) => {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = node.href;
          if (node.media) link.media = node.media;
          link.dataset.jiraCapture = 'true';
          document.head.appendChild(link);
        });
        if (active) setPage({ markup: doc.body.innerHTML });
      })
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
      document.querySelectorAll('[data-jira-capture="true"]').forEach((node) => node.remove());
      for (const attribute of [...document.documentElement.attributes]) document.documentElement.removeAttribute(attribute.name);
      for (const [name, value] of originalHtml) document.documentElement.setAttribute(name, value);
      for (const attribute of [...document.body.attributes]) document.body.removeAttribute(attribute.name);
      for (const [name, value] of originalBody) document.body.setAttribute(name, value);
    };
  }, []);

  useEffect(() => {
    if (!page) return;
    const root = document.getElementById('root');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = walker.nextNode())) {
      textNode.nodeValue = textNode.nodeValue.replace(/Atlassian|Jira/gi, 'OnTrack');
    }
    const video = root.querySelector('video.ontrack-hero-video');
    let observer;
    let button;
    let onControl;
    let pointerScene;
    let pointerCanvas;
    let generatedPointerCanvas = false;
    let pointerResizeObserver;
    let pointerFrame = 0;
    let pointerX = null;
    let pointerY = null;
    let pointerContext;
    let cardRow;
    let originalCardRowClass;
    let restorePointerStyles = [];
    let typewriterTimer;
    let restoreTypewriter;
    const restoreTypewriterStyles = [];
    const saveStyle = (element) => {
      restorePointerStyles.push([element, element.getAttribute('style')]);
    };
    if (video) {
      const source = video.querySelector('source');
      const updateControl = (playing) => {
        button?.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
        button?.setAttribute('aria-pressed', String(playing));
      };
      button = video.parentElement?.querySelector('[data-testid="play-pause-controls"]');
      onControl = (event) => {
        event.preventDefault();
        if (video.paused) video.play().then(() => updateControl(true)).catch(() => {});
        else { video.pause(); updateControl(false); }
      };
      button?.addEventListener('click', onControl);
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (source && !source.src) {
              source.src = source.dataset.src || '/ontrack-hero-branded.mp4';
              video.load();
            }
            video.play().then(() => updateControl(true)).catch(() => {});
          } else {
            video.pause();
            updateControl(false);
          }
        }
      }, { threshold: 0.25 });
      observer.observe(video);
    }
    const eraTitle = [...root.querySelectorAll('*')].find((element) =>
      element.childElementCount === 0 && element.textContent.trim() === 'OnTrack for the AI era'
    );
    if (eraTitle) {
      const scaledCard = eraTitle.closest('[style*="transform: scale"]');
      const cardFrame = scaledCard?.parentElement;
      const frameWidth = Number.parseFloat(cardFrame?.style.width || '');
      if (scaledCard && cardFrame && Number.isFinite(frameWidth)) {
        restoreTypewriterStyles.push([cardFrame, cardFrame.getAttribute('style')]);
        cardFrame.style.width = `${Math.round(frameWidth * 1.1)}px`;
      }
      restoreTypewriterStyles.push([eraTitle, eraTitle.getAttribute('style')]);
      eraTitle.style.fontSize = '34px';
    }
    if (eraTitle?.nextElementSibling) {
      const commandLines = eraTitle.nextElementSibling;
      const originalMarkup = commandLines.innerHTML;
      const originalStyle = commandLines.getAttribute('style');
      const originalAriaHidden = commandLines.getAttribute('aria-hidden');
      const candidates = [...commandLines.children];
      const line = candidates.find((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getBoundingClientRect().height > 0;
      }) || candidates.at(-1);

      if (line) {
        const phrases = [
          { text: 'built for agents', color: '#1E88FF' },
          { text: 'connect anywhere', color: '#94C748' },
          { text: 'all your context', color: '#7BD3EA' },
          { text: 'in your CLI', color: '#FFC716' },
        ];
        const prefix = document.createElement('span');
        prefix.textContent = '>';
        prefix.style.cssText = 'color:#B1E4F7;margin-right:10px';
        const phrase = document.createElement('span');
        const caret = document.createElement('span');
        line.classList.add('ontrack-typewriter-line');
        caret.className = 'ontrack-typewriter-caret';
        caret.setAttribute('aria-hidden', 'true');
        line.replaceChildren(prefix, phrase, caret);
        line.style.display = 'inline-flex';
        line.style.alignItems = 'center';
        line.style.whiteSpace = 'nowrap';
        line.style.fontFamily = '"OnTrack Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
        line.style.fontSize = '34px';
        line.style.lineHeight = '1.25';
        line.style.color = '#FFFFFF';
        commandLines.replaceChildren(line);
        commandLines.style.display = 'flex';
        commandLines.style.flexDirection = 'column';
        commandLines.style.alignItems = 'flex-start';
        commandLines.style.width = 'max-content';
        commandLines.style.maxWidth = '100%';
        commandLines.setAttribute('aria-hidden', 'false');
        commandLines.setAttribute('aria-label', 'OnTrack for the AI era');

        let phraseIndex = 0;
        let characterCount = 0;
        let deleting = false;
        const animate = () => {
          const current = phrases[phraseIndex];
          phrase.textContent = current.text.slice(0, characterCount);
          phrase.style.color = current.color;

          let delay = deleting ? 42 : 72;
          if (!deleting && characterCount === current.text.length) {
            deleting = true;
            delay = 1350;
          } else if (deleting && characterCount === 0) {
            deleting = false;
            phraseIndex = (phraseIndex + 1) % phrases.length;
            delay = 240;
          } else {
            characterCount += deleting ? -1 : 1;
          }
          typewriterTimer = window.setTimeout(animate, delay);
        };
        typewriterTimer = window.setTimeout(animate, 250);
        restoreTypewriter = () => {
          window.clearTimeout(typewriterTimer);
          commandLines.innerHTML = originalMarkup;
          if (originalStyle === null) commandLines.removeAttribute('style');
          else commandLines.setAttribute('style', originalStyle);
          if (originalAriaHidden === null) commandLines.removeAttribute('aria-hidden');
          else commandLines.setAttribute('aria-hidden', originalAriaHidden);
          for (const [element, style] of restoreTypewriterStyles.reverse()) {
            if (style === null) element.removeAttribute('style');
            else element.setAttribute('style', style);
          }
        };
      }
    }
    if (eraTitle) {
      let candidate = eraTitle;
      while (candidate && candidate !== root) {
        const content = candidate.textContent.toLowerCase();
        if (
          candidate.querySelector('canvas') &&
          content.includes('works with') &&
          content.includes('embed agents in your existing workflow') &&
          content.includes('scale ai responsibly')
        ) {
          pointerScene = candidate;
          break;
        }
        candidate = candidate.parentElement;
      }
    }
    if (pointerScene) {
      const cardTitles = [
        'Embed agents in your existing workflow',
        'Teamwork Graph CLI',
        'Scale AI responsibly',
      ];
      const cardHeadings = [...pointerScene.querySelectorAll('h3')].filter((heading) =>
        cardTitles.includes(heading.textContent.trim())
      );
      const cardColumns = cardHeadings.map((heading) => heading.closest('div[class*="_vhvkte8j"]')).filter(Boolean);
      if (cardColumns.length === 3) {
        cardRow = cardColumns[0].parentElement;
        if (cardColumns.every((column) => column.parentElement === cardRow)) {
          saveStyle(cardRow);
          originalCardRowClass = cardRow.getAttribute('class');
          cardRow.classList.add('ontrack-ai-cards-row');
          cardRow.style.display = 'grid';
          cardRow.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
          cardRow.style.alignItems = 'start';
          cardRow.style.gap = '40px';
        }
        cardColumns.forEach((column, index) => {
          saveStyle(column);
          column.style.alignSelf = 'start';
          column.style.justifySelf = 'stretch';
          column.style.marginTop = '0';
          const stack = column.firstElementChild;
          if (stack) {
            saveStyle(stack);
            stack.style.display = 'grid';
            stack.style.gridTemplateRows = '44px auto';
            stack.style.alignContent = 'start';
            stack.style.justifyItems = 'start';
            stack.style.rowGap = '20px';
            stack.style.width = '100%';
          }
          const icon = column.querySelector('canvas');
          const context = icon?.getContext('2d');
          if (!icon || !context) return;
          saveStyle(icon);
          icon.style.display = 'block';
          icon.style.position = 'relative';
          icon.style.width = '44px';
          icon.style.height = '44px';
          icon.style.margin = '0';
          const ratioX = icon.width / 44;
          const ratioY = icon.height / 44;
          context.setTransform(ratioX, 0, 0, ratioY, 0, 0);
          context.clearRect(0, 0, 44, 44);
          context.fillStyle = '#2684FF';
          const pixel = (x, y, size = 2) => context.fillRect(x, y, size, size);
          if (index === 0) {
            for (let y = 4; y <= 38; y += 3) {
              for (let x = 4; x <= 38; x += 3) {
                const radius = Math.hypot(x - 21, y - 21);
                if ([7, 13, 19].some((edge) => Math.abs(radius - edge) <= 1.6) && ((x + y) % 6 !== 1)) pixel(x, y, 2.5);
              }
            }
          } else if (index === 1) {
            const points = [[8, 32], [11, 29], [14, 26], [17, 23], [20, 20], [23, 17], [26, 19], [29, 21], [32, 15], [35, 9]];
            points.forEach(([x, y], pointIndex) => pixel(x, y, pointIndex === 0 || pointIndex === points.length - 1 ? 4 : 3));
            for (let offset = 0; offset < 4; offset += 2) {
              pixel(5 + offset, 8 + offset, 2);
              pixel(34 - offset, 29 + offset, 2);
            }
          } else {
            for (let y = 7; y <= 34; y += 4) {
              for (let x = 7; x <= 34; x += 4) {
                const leftBlock = x < 21 && y < 25 && x + y > 15;
                const rightBlock = x >= 21 && y >= 15 && x + y < 59;
                if (leftBlock || rightBlock) pixel(x, y, 3);
              }
            }
            pixel(19, 5, 3);
            pixel(23, 35, 3);
          }
        });
      }
      pointerCanvas = [...pointerScene.querySelectorAll('canvas')].find((canvas) =>
        canvas.width >= 300 && canvas.height >= 300
      );
      if (!pointerCanvas) {
        pointerCanvas = document.createElement('canvas');
        pointerCanvas.setAttribute('aria-hidden', 'true');
        pointerScene.prepend(pointerCanvas);
        generatedPointerCanvas = true;
      }
      pointerContext = pointerCanvas?.getContext('2d');
      if (pointerCanvas && pointerContext) {
        saveStyle(pointerScene);
        pointerScene.style.position = getComputedStyle(pointerScene).position === 'static' ? 'relative' : pointerScene.style.position;
        pointerScene.style.isolation = 'isolate';
        pointerScene.querySelectorAll(':scope > *').forEach((child) => {
          if (child === pointerCanvas) return;
          saveStyle(child);
          if (!child.textContent.trim()) {
            child.style.position = 'absolute';
            child.style.inset = '0';
            child.style.zIndex = '0';
          } else {
            if (getComputedStyle(child).position === 'static') child.style.position = 'relative';
            child.style.zIndex = '2';
          }
        });
        saveStyle(pointerCanvas);
        pointerCanvas.style.position = 'absolute';
        pointerCanvas.style.inset = '0';
        pointerCanvas.style.width = '100%';
        pointerCanvas.style.height = '100%';
        pointerCanvas.style.zIndex = '1';
        pointerCanvas.style.pointerEvents = 'none';
        pointerCanvas.style.opacity = '1';

        const drawPointerField = () => {
          pointerFrame = 0;
          const bounds = pointerScene.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
          const width = Math.round(bounds.width * pixelRatio);
          const height = Math.round(bounds.height * pixelRatio);
          if (pointerCanvas.width !== width || pointerCanvas.height !== height) {
            pointerCanvas.width = width;
            pointerCanvas.height = height;
          }
          pointerContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
          pointerContext.clearRect(0, 0, bounds.width, bounds.height);
          const step = 25;
          const radius = 126;
          const active = pointerX !== null && pointerY !== null;
          const shiftX = active ? (pointerX / bounds.width - 0.5) * 12 : 0;
          const shiftY = active ? (pointerY / bounds.height - 0.5) * 12 : 0;
          pointerContext.fillStyle = 'rgba(190, 197, 208, 0.30)';
          for (let baseY = 12; baseY < bounds.height; baseY += step) {
            for (let baseX = 12; baseX < bounds.width; baseX += step) {
              let x = baseX + shiftX;
              let y = baseY + shiftY;
              let dotRadius = 0.9;
              if (active) {
                const dx = baseX - pointerX;
                const dy = baseY - pointerY;
                const distance = Math.hypot(dx, dy);
                if (distance < radius && distance > 0) {
                  const repel = (1 - distance / radius) * 17;
                  x += (dx / distance) * repel;
                  y += (dy / distance) * repel;
                  dotRadius += (1 - distance / radius) * 0.55;
                }
              }
              pointerContext.beginPath();
              pointerContext.arc(x, y, dotRadius, 0, Math.PI * 2);
              pointerContext.fill();
            }
          }
        };
        const schedulePointerDraw = () => {
          if (!pointerFrame) pointerFrame = requestAnimationFrame(drawPointerField);
        };
        const onPointerMove = (event) => {
          const bounds = pointerScene.getBoundingClientRect();
          pointerX = Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
          pointerY = Math.max(0, Math.min(bounds.height, event.clientY - bounds.top));
          schedulePointerDraw();
        };
        const onPointerLeave = () => {
          pointerX = null;
          pointerY = null;
          schedulePointerDraw();
        };
        pointerScene.addEventListener('pointermove', onPointerMove, { passive: true });
        pointerScene.addEventListener('pointerleave', onPointerLeave, { passive: true });
        window.addEventListener('resize', schedulePointerDraw);
        pointerResizeObserver = new ResizeObserver(schedulePointerDraw);
        pointerResizeObserver.observe(pointerScene);
        schedulePointerDraw();
        pointerScene.__ontrackPointerCleanup = () => {
          pointerScene.removeEventListener('pointermove', onPointerMove);
          pointerScene.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('resize', schedulePointerDraw);
          pointerResizeObserver?.disconnect();
          if (pointerFrame) cancelAnimationFrame(pointerFrame);
          for (const [element, style] of restorePointerStyles.reverse()) {
            if (style === null) element.removeAttribute('style');
            else element.setAttribute('style', style);
          }
          if (cardRow && originalCardRowClass !== null) cardRow.setAttribute('class', originalCardRowClass);
          if (generatedPointerCanvas) pointerCanvas.remove();
          delete pointerScene.__ontrackPointerCleanup;
        };
      }
    }
    root.querySelectorAll('img[alt]').forEach((img) => {
      if (!/^(Jira|Atlassian)( logo)?$/i.test(img.alt.trim())) return;
      const mark = document.createElement('span');
      mark.className = 'ontrack-logo-mark';
      mark.textContent = 'OT';
      mark.setAttribute('aria-label', 'OnTrack logo');
      img.replaceWith(mark);
    });
    return () => {
      observer?.disconnect();
      button?.removeEventListener('click', onControl);
      pointerScene?.__ontrackPointerCleanup?.();
      restoreTypewriter?.();
    };
  }, [page]);

  useEffect(() => {
    if (!openMenu) return undefined;
    const closeOutside = (event) => {
      if (!event.target.closest?.('.ontrack-nav-item')) setOpenMenu('');
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenMenu('');
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openMenu]);

  if (error) return <main style={{ padding: 32, fontFamily: 'sans-serif' }}>Could not load the React-rendered page: {error}</main>;
  if (page === null) return <main style={{ padding: 32, fontFamily: 'sans-serif' }}>Loading OnTrack page…</main>;
  return <><style>{`.ontrack-logo-mark{display:inline-flex;align-items:center;justify-content:center;background:#1868db;border-radius:8px;width:36px;height:36px;vertical-align:middle}.ontrack-wordmark{font-family:'Charlie Display','Atlassian Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:22px;font-weight:450!important;margin-left:9px;letter-spacing:-.55px;color:#101214}.ontrack-hero-video{display:block!important;vertical-align:top}.ontrack-video-frame,.ontrack-video-shell{margin-bottom:0!important;padding-bottom:0!important}.ontrack-nav-item{position:relative;display:flex;align-items:center}.ontrack-nav-link{display:inline-flex;align-items:center;gap:7px;padding:10px 0;border:0;background:none;color:inherit;cursor:pointer;font:inherit;text-decoration:none}.ontrack-nav-link[aria-expanded="true"]{color:#0052cc}.ontrack-nav-link[aria-expanded="true"] .chevron-icon{transform:rotate(180deg)}.ontrack-nav-link:focus-visible{outline:2px solid #1868db;outline-offset:3px;border-radius:4px}.ontrack-nav-menu{position:fixed;z-index:10000;top:100px;left:clamp(24px,24.3vw,466px);width:min(780px,calc(100vw - clamp(24px,24.3vw,466px) - 24px));min-height:0;padding:44px;background:#fff;border:1px solid #dfe1e6;border-radius:20px;box-shadow:0 12px 32px #091e4230;color:#101214;text-align:left;white-space:normal}.ontrack-nav-menu-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px}.ontrack-nav-menu-column h2{margin:4px 0 28px;color:#101214;text-transform:uppercase;font:700 12px/1.2 var(--bxp-charlie-text-font-family),-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}.ontrack-nav-list{list-style:none;margin:0;padding:0}.ontrack-nav-list li{margin:0;padding:0}.ontrack-nav-option{display:block;width:fit-content;margin:0 0 25px;padding:0;border:0;background:none;color:#101214;text-decoration:none;font:400 15px/1.25 var(--bxp-charlie-text-font-family),-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;cursor:pointer}.ontrack-nav-option:hover,.ontrack-nav-option:focus-visible{color:#0052cc;text-decoration:underline;text-underline-offset:4px;outline:0}.ontrack-nav-menu-footer{display:flex;justify-content:flex-end;align-items:center;margin-top:2px;padding-top:12px;border-top:1px solid #ebecf0;color:#626f86;font-size:11px}.ontrack-nav-menu-footer a{color:#0052cc;font-weight:600;text-decoration:none}.ontrack-typewriter-caret{display:inline-block;flex:none;width:15px;height:32px;margin-left:4px;background:#fff;animation:ontrack-caret-blink 1s steps(2,start) infinite}@keyframes ontrack-caret-blink{to{visibility:hidden}}@media(max-width:760px){.ontrack-ai-cards-row{grid-template-columns:1fr!important;gap:32px!important}.ontrack-nav-menu{top:72px;left:12px;width:calc(100vw - 24px);min-height:auto;max-height:calc(100vh - 90px);overflow:auto;padding:24px 22px;border-radius:14px}.ontrack-nav-menu-grid{grid-template-columns:1fr;gap:14px}.ontrack-nav-menu-column h2{margin:5px 0 12px}.ontrack-nav-option{margin-bottom:14px;font-size:16px}.ontrack-nav-menu-footer{margin-top:3px}}@media(max-width:600px){.ontrack-typewriter-line{font-size:20px!important}.ontrack-typewriter-caret{width:10px;height:22px}}`}</style>{parse(page.markup, { replace: (node) => {
    if (node.type !== 'tag' || node.name !== 'li') return undefined;
    const anchor = node.children?.find((child) => child.type === 'tag' && child.name === 'a');
    const label = anchor?.attribs?.['aria-label'];
    const entries = navigationMenus[label];
    if (!entries) return undefined;
    const expanded = openMenu === label;
    const anchorProps = { href: '#', className: `${anchor.attribs?.class || ''} ontrack-nav-link`, role: 'button', 'aria-label': label, 'aria-haspopup': 'true', 'aria-expanded': expanded, 'aria-controls': `ontrack-menu-${label.toLowerCase()}`, onClick: (event) => { event.preventDefault(); setOpenMenu((current) => current === label ? '' : label); }, onKeyDown: (event) => { if (event.key === 'Escape') setOpenMenu(''); } };
    return <li className={`${node.attribs?.class || ''} ontrack-nav-item`}>
      <a {...anchorProps}>{domToReact(anchor.children)}</a>
      {expanded && <div className="ontrack-nav-menu" id={`ontrack-menu-${label.toLowerCase()}`} role="region" aria-label={`${label} menu`}><div className="ontrack-nav-menu-grid">{entries.map((column) => <section className="ontrack-nav-menu-column" key={column.title}><h2>{column.title}</h2><ul className="ontrack-nav-list" role="menu" aria-label={column.title}>{column.items.map((item) => <li role="none" key={item}><a className="ontrack-nav-option" role="menuitem" href="/home">{item}</a></li>)}</ul></section>)}</div></div>}
      {node.children?.filter((child) => child !== anchor).map((child, index) => <React.Fragment key={index}>{domToReact([child])}</React.Fragment>)}
    </li>;
  }})}</>;
}
