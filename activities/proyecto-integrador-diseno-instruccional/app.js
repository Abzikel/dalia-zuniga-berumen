(() => {
    const TOTAL_PAGES = BOOK_PAGES.length;

    // DOM references
    const bookFrame = document.getElementById('book-frame');
    const pageLeftEl = document.getElementById('page-left');
    const pageRightEl = document.getElementById('page-right');
    const flipSheet = document.getElementById('flip-sheet');
    const flipFront = document.getElementById('flip-front');
    const flipBack = document.getElementById('flip-back');
    const bookStage = document.getElementById('book-stage');

    const btnToc = document.getElementById('btn-toc');
    const btnCloseToc = document.getElementById('btn-close-toc');
    const tocDrawer = document.getElementById('toc-drawer');
    const tocList = document.getElementById('toc-list');

    const btnSearch = document.getElementById('btn-search');
    const btnCloseSearch = document.getElementById('btn-close-search');
    const searchDrawer = document.getElementById('search-drawer');
    const searchInput = document.getElementById('search-input');
    const btnClearSearch = document.getElementById('btn-clear-search');
    const searchStatus = document.getElementById('search-status');
    const searchResults = document.getElementById('search-results');
    const drawerBackdrop = document.getElementById('drawer-backdrop');

    const btnLayout = document.getElementById('btn-layout');
    const layoutLabel = document.getElementById('layout-label');
    const btnZoomOut = document.getElementById('btn-zoom-out');
    const btnZoomIn = document.getElementById('btn-zoom-in');
    const zoomLabel = document.getElementById('zoom-label');

    const btnFirst = document.getElementById('btn-first');
    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const btnLast = document.getElementById('btn-last');
    const btnPrevSide = document.getElementById('btn-prev-side');
    const btnNextSide = document.getElementById('btn-next-side');

    const pageSlider = document.getElementById('page-slider');
    const spreadIndicator = document.getElementById('spread-indicator');
    const activeChapterLabel = document.getElementById('active-chapter-label');
    const gotoForm = document.getElementById('goto-form');
    const gotoInput = document.getElementById('goto-input');

    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    const lightboxClose = document.getElementById('lightbox-close');

    // Reader state
    let currentPage = 1;
    let preferSingleMode = false;
    let isFlipping = false;
    let zoomLevel = 1;
    let activeSearchQuery = '';

    // Normalize accents for Spanish-friendly search
    function normalizeText(str) {
        return str
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function isSingleView() {
        return preferSingleMode || window.innerWidth <= 980;
    }

    function getChapterForPage(pageNum) {
        let match = BOOK_CHAPTERS[0];
        for (const ch of BOOK_CHAPTERS) {
            if (ch.page <= pageNum) {
                match = ch;
            } else {
                break;
            }
        }
        return match;
    }

    // Build complete UAG page HTML (header, body, footer)
    function buildPageMarkup(pageNum) {
        if (!pageNum || pageNum < 1 || pageNum > TOTAL_PAGES) {
            return '';
        }
        const data = BOOK_PAGES[pageNum - 1];
        return `
            <div class="uag-page-header">
                <div class="uag-header-row">
                    <img class="uag-logo" src="assets/images/uag-logo.png" alt="UAG Powered by Arizona State University" />
                    <div class="uag-course-title">Diseño<br>instruccional</div>
                </div>
                <div class="uag-bar"></div>
            </div>
            <div class="uag-page-body">${data.html}</div>
            <div class="uag-page-footer">
                <span class="page-number-badge">${pageNum}</span>
                <img class="uag-owl" src="assets/images/uag-owl.png" alt="Búho UAG" />
            </div>
        `;
    }

    // Highlight matching search terms inside a rendered page body
    function highlightMatchesInElement(container, query) {
        if (!query || query.length < 2) return;
        const body = container.querySelector('.uag-page-body');
        if (!body) return;

        const normQuery = normalizeText(query);
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
            if (node.nodeValue && node.nodeValue.trim()) {
                textNodes.push(node);
            }
        }

        for (const textNode of textNodes) {
            const raw = textNode.nodeValue;
            const norm = normalizeText(raw);
            let idx = norm.indexOf(normQuery);
            if (idx === -1) continue;

            const frag = document.createDocumentFragment();
            let lastIdx = 0;
            while (idx !== -1) {
                if (idx > lastIdx) {
                    frag.appendChild(document.createTextNode(raw.slice(lastIdx, idx)));
                }
                const mark = document.createElement('mark');
                mark.className = 'search-hit';
                mark.textContent = raw.slice(idx, idx + query.length);
                frag.appendChild(mark);
                lastIdx = idx + query.length;
                idx = norm.indexOf(normQuery, lastIdx);
            }
            if (lastIdx < raw.length) {
                frag.appendChild(document.createTextNode(raw.slice(lastIdx)));
            }
            textNode.parentNode.replaceChild(frag, textNode);
        }
    }

    // Determine left and right pages for current view
    function getVisiblePages(targetPage) {
        if (isSingleView() || targetPage === 1) {
            return { left: null, right: targetPage, single: true };
        }
        // Open book spread: even page on left, odd page on right (2-3, 4-5, ..., 114-115)
        const left = targetPage % 2 === 0 ? targetPage : targetPage - 1;
        const right = left + 1 <= TOTAL_PAGES ? left + 1 : null;
        return { left, right, single: false };
    }

    function renderSlot(el, pageNum) {
        if (!pageNum) {
            el.classList.add('blank-page');
            el.innerHTML = '';
            return;
        }
        el.classList.remove('blank-page');
        el.innerHTML = buildPageMarkup(pageNum);
        if (activeSearchQuery) {
            highlightMatchesInElement(el, activeSearchQuery);
        }
        bindPageInteractions(el);
    }

    function bindPageInteractions(container) {
        // Clickable TOC items on page 2
        container.querySelectorAll('.toc-page-item[data-goto]').forEach((item) => {
            item.addEventListener('click', () => {
                const target = parseInt(item.dataset.goto, 10);
                if (!Number.isNaN(target)) goToPage(target, true);
            });
        });

        // Lightbox trigger for infographics
        container.querySelectorAll('.zoomable-img').forEach((img) => {
            img.addEventListener('click', () => {
                lightboxImg.src = img.src;
                lightboxImg.alt = img.alt;
                const fig = img.closest('figure');
                const cap = fig ? fig.querySelector('figcaption') : null;
                lightboxCaption.textContent = cap ? cap.textContent : img.alt;
                lightbox.hidden = false;
            });
        });
    }

    function updateChrome() {
        const view = getVisiblePages(currentPage);
        bookFrame.classList.toggle('single-mode', view.single);

        pageSlider.value = String(currentPage);
        gotoInput.value = String(currentPage);

        if (view.single) {
            spreadIndicator.textContent = currentPage === 1
                ? `Portada (pág. 1 de ${TOTAL_PAGES})`
                : `Página ${currentPage} de ${TOTAL_PAGES}`;
        } else if (view.right) {
            spreadIndicator.textContent = `Páginas ${view.left}–${view.right} de ${TOTAL_PAGES}`;
        } else {
            spreadIndicator.textContent = `Página ${view.left} de ${TOTAL_PAGES}`;
        }

        const ch = getChapterForPage(currentPage);
        activeChapterLabel.textContent = ch.num ? `${ch.num} ${ch.title}` : ch.title;

        // Update active state in TOC drawer
        tocList.querySelectorAll('.toc-drawer-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.chapterId === ch.id);
        });

        const atStart = currentPage <= 1;
        const atEnd = view.single ? currentPage >= TOTAL_PAGES : (view.right || view.left) >= TOTAL_PAGES;
        btnFirst.disabled = atStart;
        btnPrev.disabled = atStart;
        btnPrevSide.disabled = atStart;
        btnNext.disabled = atEnd;
        btnLast.disabled = atEnd;
        btnNextSide.disabled = atEnd;

        layoutLabel.textContent = preferSingleMode ? '1 pág.' : '2 págs.';

        // Sync URL hash without adding history spam
        const desiredHash = `#p=${currentPage}`;
        if (location.hash !== desiredHash) {
            history.replaceState(null, '', desiredHash);
        }
    }

    function renderImmediate() {
        const view = getVisiblePages(currentPage);
        renderSlot(pageLeftEl, view.left);
        renderSlot(pageRightEl, view.right);
        updateChrome();
    }

    function goToPage(targetPage, animate = true) {
        const clamped = Math.max(1, Math.min(TOTAL_PAGES, targetPage));
        if (clamped === currentPage && !isFlipping) {
            renderImmediate();
            return;
        }
        if (isFlipping) return;

        const prevView = getVisiblePages(currentPage);
        const nextView = getVisiblePages(clamped);
        const goingForward = clamped > currentPage;

        if (!animate) {
            currentPage = clamped;
            renderImmediate();
            return;
        }

        // 3D leaf-turn animation
        isFlipping = true;
        flipSheet.classList.remove('flipping-next', 'flipping-prev');

        if (goingForward) {
            const frontPage = prevView.right || prevView.left;
            const backPage = nextView.single ? nextView.right : nextView.left;
            flipFront.innerHTML = buildPageMarkup(frontPage);
            flipBack.innerHTML = buildPageMarkup(backPage);

            // Prepare underlying right page immediately so it reveals as leaf turns
            currentPage = clamped;
            bookFrame.classList.toggle('single-mode', nextView.single);
            renderSlot(pageRightEl, nextView.right);

            void flipSheet.offsetWidth;
            flipSheet.classList.add('flipping-next');
        } else {
            const frontPage = nextView.right;
            const backPage = prevView.single ? prevView.right : prevView.left;
            flipFront.innerHTML = buildPageMarkup(frontPage);
            flipBack.innerHTML = buildPageMarkup(backPage);

            currentPage = clamped;
            bookFrame.classList.toggle('single-mode', nextView.single);
            renderSlot(pageLeftEl, nextView.left);

            void flipSheet.offsetWidth;
            flipSheet.classList.add('flipping-prev');
        }

        window.setTimeout(() => {
            flipSheet.classList.remove('flipping-next', 'flipping-prev');
            flipFront.innerHTML = '';
            flipBack.innerHTML = '';
            renderImmediate();
            isFlipping = false;
        }, 560);
    }

    function stepForward() {
        const view = getVisiblePages(currentPage);
        if (view.single) {
            if (currentPage < TOTAL_PAGES) goToPage(currentPage + 1, true);
        } else {
            const next = (view.right || view.left) + 1;
            if (next <= TOTAL_PAGES) goToPage(next, true);
        }
    }

    function stepBackward() {
        const view = getVisiblePages(currentPage);
        if (view.single) {
            if (currentPage > 1) goToPage(currentPage - 1, true);
        } else {
            const prev = view.left - 1;
            if (prev >= 1) goToPage(prev, true);
        }
    }

    // Drawer helpers
    function closeDrawers() {
        tocDrawer.classList.remove('open');
        searchDrawer.classList.remove('open');
        tocDrawer.setAttribute('aria-hidden', 'true');
        searchDrawer.setAttribute('aria-hidden', 'true');
        btnToc.setAttribute('aria-expanded', 'false');
        btnSearch.setAttribute('aria-expanded', 'false');
        drawerBackdrop.hidden = true;
    }

    function openDrawer(drawer, triggerBtn) {
        closeDrawers();
        drawer.classList.add('open');
        drawer.setAttribute('aria-hidden', 'false');
        triggerBtn.setAttribute('aria-expanded', 'true');
        drawerBackdrop.hidden = false;
    }

    // Populate TOC drawer
    function initTocDrawer() {
        const frag = document.createDocumentFragment();
        for (const ch of BOOK_CHAPTERS) {
            const li = document.createElement('li');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'toc-drawer-btn';
            btn.dataset.chapterId = ch.id;
            btn.innerHTML = `
                ${ch.num ? `<span class="toc-drawer-num">${ch.num}</span>` : ''}
                <span class="toc-drawer-title">${ch.title}</span>
                <span class="toc-drawer-page">p. ${ch.page}</span>
            `;
            btn.addEventListener('click', () => {
                closeDrawers();
                goToPage(ch.page, true);
            });
            li.appendChild(btn);
            frag.appendChild(li);
        }
        tocList.appendChild(frag);
    }

    // Full-text search across all 115 pages
    function runSearch(query) {
        const trimmed = query.trim();
        activeSearchQuery = trimmed;
        btnClearSearch.hidden = trimmed.length === 0;

        if (trimmed.length < 2) {
            searchResults.innerHTML = '';
            searchStatus.textContent = 'Escribe al menos 2 caracteres para buscar en las 115 páginas.';
            renderImmediate();
            return;
        }

        const normQuery = normalizeText(trimmed);
        const matches = [];
        for (const p of BOOK_PAGES) {
            const normText = normalizeText(p.text);
            const idx = normText.indexOf(normQuery);
            if (idx !== -1) {
                const start = Math.max(0, idx - 46);
                const end = Math.min(p.text.length, idx + trimmed.length + 74);
                const prefix = start > 0 ? '…' : '';
                const suffix = end < p.text.length ? '…' : '';
                const slice = p.text.slice(start, end);
                const localIdx = idx - start;
                const safeBefore = slice.slice(0, localIdx).replace(/</g, '&lt;');
                const safeHit = slice.slice(localIdx, localIdx + trimmed.length).replace(/</g, '&lt;');
                const safeAfter = slice.slice(localIdx + trimmed.length).replace(/</g, '&lt;');
                matches.push({
                    page: p.page,
                    chapter: getChapterForPage(p.page),
                    snippetHtml: `${prefix}${safeBefore}<mark>${safeHit}</mark>${safeAfter}${suffix}`
                });
            }
        }

        searchStatus.textContent = matches.length === 0
            ? `No se encontraron resultados para “${trimmed}”.`
            : `${matches.length} ${matches.length === 1 ? 'página encontrada' : 'páginas encontradas'} con “${trimmed}”.`;

        const frag = document.createDocumentFragment();
        for (const m of matches) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'search-result-item';
            const chName = m.chapter.num ? `${m.chapter.num} ${m.chapter.title}` : m.chapter.title;
            item.innerHTML = `
                <div class="search-result-meta">
                    <span>Página ${m.page}</span>
                    <span>${chName.slice(0, 28)}${chName.length > 28 ? '…' : ''}</span>
                </div>
                <div class="search-result-snippet">${m.snippetHtml}</div>
            `;
            item.addEventListener('click', () => {
                closeDrawers();
                goToPage(m.page, true);
            });
            frag.appendChild(item);
        }
        searchResults.innerHTML = '';
        searchResults.appendChild(frag);
        renderImmediate();
    }

    // Zoom controls
    function setZoom(nextZoom) {
        zoomLevel = Math.max(0.75, Math.min(1.4, Math.round(nextZoom * 100) / 100));
        document.documentElement.style.setProperty('--zoom', String(zoomLevel));
        zoomLabel.textContent = `${Math.round(zoomLevel * 100)}%`;
    }

    // Event wiring
    btnToc.addEventListener('click', () => openDrawer(tocDrawer, btnToc));
    btnCloseToc.addEventListener('click', closeDrawers);
    btnSearch.addEventListener('click', () => {
        openDrawer(searchDrawer, btnSearch);
        window.setTimeout(() => searchInput.focus(), 80);
    });
    btnCloseSearch.addEventListener('click', closeDrawers);
    drawerBackdrop.addEventListener('click', closeDrawers);

    searchInput.addEventListener('input', (e) => runSearch(e.target.value));
    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        runSearch('');
        searchInput.focus();
    });

    btnLayout.addEventListener('click', () => {
        preferSingleMode = !preferSingleMode;
        renderImmediate();
    });

    btnZoomOut.addEventListener('click', () => setZoom(zoomLevel - 0.1));
    btnZoomIn.addEventListener('click', () => setZoom(zoomLevel + 0.1));

    btnFirst.addEventListener('click', () => goToPage(1, true));
    btnLast.addEventListener('click', () => goToPage(TOTAL_PAGES, true));
    btnPrev.addEventListener('click', stepBackward);
    btnPrevSide.addEventListener('click', stepBackward);
    btnNext.addEventListener('click', stepForward);
    btnNextSide.addEventListener('click', stepForward);

    pageSlider.addEventListener('input', (e) => {
        const p = parseInt(e.target.value, 10);
        if (!Number.isNaN(p)) goToPage(p, false);
    });

    gotoForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const p = parseInt(gotoInput.value, 10);
        if (!Number.isNaN(p)) goToPage(p, true);
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (!lightbox.hidden) {
            if (e.key === 'Escape') lightbox.hidden = true;
            return;
        }
        const tag = document.activeElement ? document.activeElement.tagName : '';
        if (e.key === 'Escape') {
            closeDrawers();
            return;
        }
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            openDrawer(searchDrawer, btnSearch);
            window.setTimeout(() => searchInput.focus(), 80);
            return;
        }
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (e.key === 'ArrowRight' || e.key === 'PageDown') {
            e.preventDefault();
            stepForward();
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
            e.preventDefault();
            stepBackward();
        }
    });

    // Touch swipe support for mobile reading
    let touchStartX = 0;
    let touchStartY = 0;
    bookStage.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    bookStage.addEventListener('touchend', (e) => {
        if (e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0) stepForward();
            else stepBackward();
        }
    }, { passive: true });

    // Lightbox close handlers
    lightboxClose.addEventListener('click', () => { lightbox.hidden = true; });
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) lightbox.hidden = true;
    });

    window.addEventListener('resize', () => renderImmediate());

    // Read initial page from URL hash (#p=53)
    function parseInitialPage() {
        const match = location.hash.match(/p=(\d+)/);
        if (match) {
            const p = parseInt(match[1], 10);
            if (p >= 1 && p <= TOTAL_PAGES) return p;
        }
        return 1;
    }

    initTocDrawer();
    currentPage = parseInitialPage();
    renderImmediate();
})();
