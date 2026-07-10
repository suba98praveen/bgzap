document.addEventListener("DOMContentLoaded", () => {
  const filterTabs = Array.from(document.querySelectorAll(".tab"));
  const blogCards = Array.from(document.querySelectorAll(".blog-card"));
  const searchInput = document.getElementById("searchInput");

  const pageBtns = Array.from(document.querySelectorAll(".page-btn"));
  const prevBtn = document.querySelector(".prev-btn");
  const nextBtn = document.querySelector(".next-btn");

  const PAGE_STORAGE_KEY = "bgRemoverKitBlogCurrentPage";
  const SCROLL_STORAGE_KEY = "bgRemoverKitBlogScrollY";

  const postsPerPage = 9;

  let currentPage = 1;
  let activeCategory = "all";
  let searchTerm = "";

  function getMaxPage(total) {
    return Math.max(1, Math.ceil(total / postsPerPage));
  }

  function clampPage(page, maxPage) {
    const parsed = parseInt(page, 10);
    if (Number.isNaN(parsed)) return 1;
    return Math.min(Math.max(parsed, 1), maxPage);
  }

  function normalizeText(value) {
    return (value || "").toString().trim().toLowerCase();
  }

  function getMatchingCards() {
    return blogCards.filter((card) => {
      const cardCategory = card.getAttribute("data-category") || "";
      const title = normalizeText(card.querySelector("h2")?.textContent);
      const description = normalizeText(card.querySelector("p")?.textContent);

      const categoryMatch = activeCategory === "all" || cardCategory === activeCategory;
      const searchMatch =
        !searchTerm ||
        title.includes(searchTerm) ||
        description.includes(searchTerm);

      return categoryMatch && searchMatch;
    });
  }

  function updateUrlPage(page, pushState = false) {
    const url = new URL(window.location.href);

    if (page > 1) {
      url.searchParams.set("page", String(page));
    } else {
      url.searchParams.delete("page");
    }

    const state = { blogPage: page };

    if (pushState) {
      history.pushState(state, "", url);
    } else {
      history.replaceState(state, "", url);
    }
  }

  function getPageFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const page = parseInt(params.get("page"), 10);
    return Number.isNaN(page) ? 1 : page;
  }

  function saveBlogListState() {
    try {
      sessionStorage.setItem(PAGE_STORAGE_KEY, String(currentPage));
      sessionStorage.setItem(SCROLL_STORAGE_KEY, String(window.scrollY || 0));
    } catch (error) {
      console.warn("Could not save blog page state:", error);
    }
  }

  function getSavedPage() {
    try {
      const savedPage = parseInt(sessionStorage.getItem(PAGE_STORAGE_KEY), 10);
      return Number.isNaN(savedPage) ? null : savedPage;
    } catch (error) {
      return null;
    }
  }

  function getSavedScrollY() {
    try {
      const savedScrollY = parseInt(sessionStorage.getItem(SCROLL_STORAGE_KEY), 10);
      return Number.isNaN(savedScrollY) ? null : savedScrollY;
    } catch (error) {
      return null;
    }
  }

  function shouldRestoreSavedState() {
    const navigationEntries = performance.getEntriesByType
      ? performance.getEntriesByType("navigation")
      : [];

    const navigationType = navigationEntries.length ? navigationEntries[0].type : "";
    const cameFromBlogPost =
      document.referrer && document.referrer.includes("blog-post");

    return navigationType === "back_forward" || cameFromBlogPost;
  }

  function updatePagination(totalMatching, maxPage) {
    if (prevBtn) {
      prevBtn.disabled = currentPage <= 1;
      prevBtn.style.opacity = currentPage <= 1 ? "0.45" : "1";
      prevBtn.style.cursor = currentPage <= 1 ? "not-allowed" : "pointer";
    }

    if (nextBtn) {
      nextBtn.disabled = currentPage >= maxPage;
      nextBtn.style.opacity = currentPage >= maxPage ? "0.45" : "1";
      nextBtn.style.cursor = currentPage >= maxPage ? "not-allowed" : "pointer";
    }

    pageBtns.forEach((btn) => {
      const pageNum = parseInt(btn.textContent, 10);
      const shouldShow = pageNum <= maxPage;

      btn.style.display = shouldShow ? "inline-flex" : "none";
      btn.classList.toggle("active-page", pageNum === currentPage);
    });

    const pagination = document.querySelector(".pagination");
    if (pagination) {
      pagination.style.display = totalMatching > postsPerPage ? "flex" : "none";
    }
  }

  function renderBlogPosts(options = {}) {
    const {
      page = currentPage,
      updateUrl = true,
      pushState = false,
      scrollToGrid = false,
      restoreScroll = false
    } = options;

    const matchingCards = getMatchingCards();
    const maxPage = getMaxPage(matchingCards.length);

    currentPage = clampPage(page, maxPage);

    const start = (currentPage - 1) * postsPerPage;
    const end = start + postsPerPage;
    const visibleCards = matchingCards.slice(start, end);

    blogCards.forEach((card) => {
      card.style.display = "none";
      card.style.opacity = "0";
      card.style.transform = "translateY(18px)";
    });

    visibleCards.forEach((card, index) => {
      card.style.display = "block";

      window.setTimeout(() => {
        card.style.opacity = "1";
        card.style.transform = "translateY(0)";
      }, index * 35);
    });

    updatePagination(matchingCards.length, maxPage);

    try {
      sessionStorage.setItem(PAGE_STORAGE_KEY, String(currentPage));
    } catch (error) {
      console.warn("Could not save current page:", error);
    }

    if (updateUrl) {
      updateUrlPage(currentPage, pushState);
    }

    if (scrollToGrid) {
      const blogGrid = document.querySelector(".blog-grid");
      if (blogGrid) {
        blogGrid.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    if (restoreScroll) {
      const savedScrollY = getSavedScrollY();
      if (savedScrollY !== null) {
        window.setTimeout(() => {
          window.scrollTo({ top: savedScrollY, behavior: "auto" });
        }, 80);
      }
    }
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      filterTabs.forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");

      activeCategory = tab.getAttribute("data-filter") || "all";
      currentPage = 1;

      renderBlogPosts({
        page: 1,
        updateUrl: true,
        pushState: true,
        scrollToGrid: false
      });
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", (event) => {
      searchTerm = normalizeText(event.target.value);
      currentPage = 1;

      renderBlogPosts({
        page: 1,
        updateUrl: true,
        pushState: false,
        scrollToGrid: false
      });
    });
  }

  pageBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const pageNum = parseInt(btn.textContent, 10);
      if (!Number.isNaN(pageNum)) {
        renderBlogPosts({
          page: pageNum,
          updateUrl: true,
          pushState: true,
          scrollToGrid: true
        });
      }
    });
  });

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      if (currentPage > 1) {
        renderBlogPosts({
          page: currentPage - 1,
          updateUrl: true,
          pushState: true,
          scrollToGrid: true
        });
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      const maxPage = getMaxPage(getMatchingCards().length);
      if (currentPage < maxPage) {
        renderBlogPosts({
          page: currentPage + 1,
          updateUrl: true,
          pushState: true,
          scrollToGrid: true
        });
      }
    });
  }

  document
    .querySelectorAll('.blog-card a[href^="blog-post"], .small-card a[href^="blog-post"]')
    .forEach((link) => {
      link.addEventListener("click", saveBlogListState);
    });

  window.addEventListener("pagehide", saveBlogListState);
  window.addEventListener("beforeunload", saveBlogListState);

  window.addEventListener("popstate", () => {
    renderBlogPosts({
      page: getPageFromUrl(),
      updateUrl: false,
      scrollToGrid: true
    });
  });

  const subscribeBtn = document.getElementById("subscribeBtn");
  const newsletterEmail = document.getElementById("newsletterEmail");

  if (subscribeBtn && newsletterEmail) {
    subscribeBtn.addEventListener("click", () => {
      const email = newsletterEmail.value.trim();

      if (!email) {
        alert("Please enter your email address.");
        return;
      }

      if (!email.includes("@") || !email.includes(".")) {
        alert("Please enter a valid email address.");
        return;
      }

      alert(`Thank you for subscribing! We'll send updates to ${email}`);
      newsletterEmail.value = "";

      if (typeof gtag !== "undefined") {
        gtag("event", "subscribe", {
          event_category: "engagement",
          event_label: "Newsletter subscription"
        });
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.target && ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) {
      return;
    }

    if (event.key === "ArrowLeft" && currentPage > 1) {
      renderBlogPosts({
        page: currentPage - 1,
        updateUrl: true,
        pushState: true,
        scrollToGrid: true
      });
    }

    if (event.key === "ArrowRight") {
      const maxPage = getMaxPage(getMatchingCards().length);
      if (currentPage < maxPage) {
        renderBlogPosts({
          page: currentPage + 1,
          updateUrl: true,
          pushState: true,
          scrollToGrid: true
        });
      }
    }
  });

  const footerYear = document.querySelector(".footer-bottom p");
  if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace("2026", year);
  }

  blogCards.forEach((card) => {
    card.style.transition = "opacity 0.3s ease, transform 0.3s ease";
  });

  const urlPage = getPageFromUrl();
  const savedPage = shouldRestoreSavedState() ? getSavedPage() : null;
  const initialPage = savedPage || urlPage || 1;

  renderBlogPosts({
    page: initialPage,
    updateUrl: true,
    pushState: false,
    restoreScroll: shouldRestoreSavedState()
  });

  if (typeof gtag !== "undefined") {
    gtag("event", "page_view", {
      page_title: "Blog - BG Remover Kit",
      page_location: window.location.href
    });
  }

  console.log(`✅ BG Remover Kit blog loaded. Total posts: ${blogCards.length}`);
});
