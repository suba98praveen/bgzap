document.addEventListener("DOMContentLoaded", () => {
  const counters = document.querySelectorAll(".count-number");

  const formatNumber = (value, originalText) => {
    const number = Math.floor(value).toLocaleString();

    if (originalText.includes("%")) {
      return `${Math.floor(value)}%`;
    }

    if (originalText.includes("+")) {
      return `${number}+`;
    }

    return number;
  };

  const animateCounter = (counter) => {
    const target = Number(counter.getAttribute("data-target"));
    const originalText = counter.textContent;

    if (!target || counter.dataset.animated === "true") return;

    counter.dataset.animated = "true";

    const duration = 1400;
    const startTime = performance.now();

    const update = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const currentValue = target * easedProgress;

      counter.textContent = formatNumber(currentValue, originalText);

      if (progress < 1) {
        requestAnimationFrame(update);
      } else {
        counter.textContent = formatNumber(target, originalText);
      }
    };

    requestAnimationFrame(update);
  };

  if ("IntersectionObserver" in window) {
    const counterObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCounter(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.4
      }
    );

    counters.forEach((counter) => counterObserver.observe(counter));
  } else {
    counters.forEach(animateCounter);
  }

  const footerYear = document.querySelector(".footer-bottom p");

  if (footerYear) {
    const currentYear = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace("2026", currentYear);
  }
  if (typeof gtag !== "undefined") {
    gtag("event", "page_view", {
      page_title: "About - BG Remover Kit",
      page_location: window.location.href
    });
  }

});