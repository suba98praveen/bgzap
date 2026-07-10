// Smooth Scroll for Sidebar Links
document.querySelectorAll(".sidebar a").forEach(link => {
  link.addEventListener("click", function(e) {
    e.preventDefault();
    
    const targetId = this.getAttribute("href");
    const targetElement = document.querySelector(targetId);
    
    if (targetElement) {
      targetElement.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
      
      // Update URL without jumping
      history.pushState(null, null, targetId);
      
      // Update active link
      updateActiveLink();
    }
  });
});

// Add active class to sidebar links on scroll
const sections = document.querySelectorAll(".term-card");
const navLinks = document.querySelectorAll(".sidebar a");

function updateActiveLink() {
  let current = "";
  const scrollPosition = window.scrollY + 150;
  
  sections.forEach(section => {
    const sectionTop = section.offsetTop;
    const sectionBottom = sectionTop + section.offsetHeight;
    
    if (scrollPosition >= sectionTop && scrollPosition < sectionBottom) {
      current = "#" + section.getAttribute("id");
    }
  });
  
  navLinks.forEach(link => {
    link.classList.remove("active");
    link.style.background = "";
    link.style.color = "";
    link.style.fontWeight = "normal";
    
    if (link.getAttribute("href") === current) {
      link.classList.add("active");
      link.style.color = "#4f46ff";
      link.style.fontWeight = "600";
      link.style.background = "#ede9ff";
    } else {
      link.style.background = "transparent";
    }
  });
}

// Listen for scroll events with debounce
let ticking = false;
window.addEventListener("scroll", () => {
  if (!ticking) {
    requestAnimationFrame(() => {
      updateActiveLink();
      ticking = false;
    });
    ticking = true;
  }
});

window.addEventListener("load", () => {
  updateActiveLink();
  
  // Add current year to footer
  const footerYear = document.querySelector('.footer-bottom p');
  if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace('2026', year);
  }
});

// Add keyboard navigation for sidebar links
document.addEventListener('keydown', (e) => {
  // '?' key for help (optional)
  if (e.key === '?' && e.shiftKey) {
    const sidebar = document.querySelector('.sidebar');
    if (sidebar) {
      sidebar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
});

// Track page view for analytics
if (typeof gtag !== 'undefined') {
  gtag('event', 'page_view', {
    page_title: 'Terms & Conditions - BG Remover Kit',
    page_location: window.location.href
  });
}

// Add console log for debugging
console.log('Terms & Conditions page loaded - Smooth scroll active');
console.log('Active link highlighting enabled');