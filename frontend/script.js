// Wait for DOM to load
document.addEventListener('DOMContentLoaded', function() {
  
  // ========== ANIMATED COUNTERS FOR TRUST INDICATORS ==========
  const animateNumbers = () => {
    const trustNumbers = document.querySelectorAll('.trust-number');
    
    trustNumbers.forEach(element => {
      const target = parseInt(element.getAttribute('data-target'));
      if (!target || element.classList.contains('animated')) return;
      
      element.classList.add('animated');
      let current = 0;
      const increment = target / 50;
      const isPercentage = element.getAttribute('data-target') === '99';
      
      const timer = setInterval(() => {
        current += increment;
        if (current >= target) {
          element.textContent = isPercentage ? target + '%' : target.toLocaleString() + '+';
          clearInterval(timer);
        } else {
          element.textContent = isPercentage ? Math.floor(current) + '%' : Math.floor(current).toLocaleString();
        }
      }, 30);
    });
  };
  
  // Intersection Observer for counters
  const observerOptions = {
    threshold: 0.3,
    rootMargin: '0px'
  };
  
  const trustObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateNumbers();
        trustObserver.unobserve(entry.target);
      }
    });
  }, observerOptions);
  
  const trustSection = document.querySelector('.trust-indicators');
  if (trustSection) {
    trustObserver.observe(trustSection);
  }
  
  // ========== SCROLL ANIMATIONS FOR CARDS ==========
  const fadeElements = document.querySelectorAll('.feature, .step-card, .trust-item');
  
  const fadeObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
        fadeObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
  
  fadeElements.forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(30px)';
    el.style.transition = 'all 0.5s ease';
    fadeObserver.observe(el);
  });
  
  // ========== SMOOTH SCROLL FOR ANCHOR LINKS ==========
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      const href = this.getAttribute('href');
      if (href !== '#' && href !== '' && href !== '#main-content') {
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  });
  
  // ========== ACTIVE NAVIGATION ON SCROLL ==========
  const sections = document.querySelectorAll('section');
  const navLinks = document.querySelectorAll('.nav-menu a');
  
  window.addEventListener('scroll', () => {
    let current = '';
    const scrollPosition = window.scrollY + 150;
    
    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      const sectionBottom = sectionTop + section.offsetHeight;
      
      if (scrollPosition >= sectionTop && scrollPosition < sectionBottom) {
        current = section.getAttribute('id') || '';
      }
    });
    
    navLinks.forEach(link => {
      link.parentElement.classList.remove('active');
      const href = link.getAttribute('href');
      if (href === `#${current}` || (current === '' && href === 'index.html')) {
        link.parentElement.classList.add('active');
      }
    });
  });
  
  // ========== MOBILE MENU TOGGLE (Optional) ==========
  // Add hamburger menu for mobile if needed
  
  // ========== PRELOAD IMAGES ==========
  const preloadImages = () => {
    const images = document.querySelectorAll('img[loading="lazy"]');
    images.forEach(img => {
      if (img.complete) return;
      img.addEventListener('load', () => {
        img.style.opacity = '1';
      });
      img.style.opacity = '0';
      img.style.transition = 'opacity 0.3s ease';
    });
  };
  preloadImages();
  
  // ========== NEWSLETTER SUBSCRIPTION (if present) ==========
  const subscribeBtn = document.getElementById('subscribeBtn');
  const newsletterEmail = document.getElementById('newsletterEmail');
  
  if (subscribeBtn && newsletterEmail) {
    subscribeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const email = newsletterEmail.value.trim();
      
      if (!email) {
        alert('Please enter your email address.');
        return;
      }
      
      if (!email.includes('@') || !email.includes('.')) {
        alert('Please enter a valid email address.');
        return;
      }
      
      alert(`Thank you for subscribing! We'll send updates to ${email}`);
      newsletterEmail.value = '';
    });
  }
  
  // ========== ADD HOVER EFFECT ON CARDS ==========
  const cards = document.querySelectorAll('.step-card, .feature, .blog-card');
  cards.forEach(card => {
    card.addEventListener('mouseenter', () => {
      card.style.transition = 'all 0.3s ease';
    });
  });
  
  // ========== PERFORMANCE: DEBOUNCE SCROLL EVENTS ==========
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        // Handle scroll events
        ticking = false;
      });
      ticking = true;
    }
  });
  
  // ========== CONSOLE LOG FOR SEO VERIFICATION ==========
  console.log('BG Remover - Free Background Remover Tool');
  console.log('SEO Optimized | Fully Responsive | Fast Loading');
  
  // ========== SET CURRENT YEAR IN FOOTER ==========
  const footerYear = document.querySelector('.footer-bottom p');
  if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace('2026', year);
  }
  
});