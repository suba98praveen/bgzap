// DOM Elements
const contactForm = document.getElementById('contactForm');
const faqItems = document.querySelectorAll('.faq-item');
const faqBtn = document.querySelector('.faq-btn');

// ========== FAQ TOGGLE FUNCTIONALITY ==========
faqItems.forEach((item) => {
  const question = item.querySelector('.faq-question');
  
  if (question) {
    question.addEventListener('click', () => {
      const isExpanded = question.getAttribute('aria-expanded') === 'true';
      
      // Close other items (optional - only one open at a time)
      faqItems.forEach((otherItem) => {
        if (otherItem !== item && otherItem.classList.contains('active')) {
          otherItem.classList.remove('active');
          const otherQuestion = otherItem.querySelector('.faq-question');
          if (otherQuestion) {
            otherQuestion.setAttribute('aria-expanded', 'false');
          }
          const otherIcon = otherItem.querySelector('.faq-toggle');
          if (otherIcon) otherIcon.textContent = '+';
        }
      });
      
      // Toggle current item
      item.classList.toggle('active');
      question.setAttribute('aria-expanded', !isExpanded);
      
      // Update the icon (+ to - and vice versa)
      const icon = item.querySelector('.faq-toggle');
      if (icon) {
        icon.textContent = item.classList.contains('active') ? '−' : '+';
      }
    });
  }
});

// ========== FORM SUBMIT HANDLER ==========
if (contactForm) {
  contactForm.addEventListener('submit', function(e) {
    e.preventDefault();
    
    // Get form values
    const name = this.querySelector('#fullName')?.value.trim();
    const email = this.querySelector('#emailAddress')?.value.trim();
    const subject = this.querySelector('#messageSubject')?.value.trim();
    const message = this.querySelector('#messageContent')?.value.trim();
    
    // Validation
    if (!name || !email || !subject || !message) {
      showMessage('Please fill in all fields before submitting.', 'error');
      return;
    }
    
    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      showMessage('Please enter a valid email address.', 'error');
      return;
    }
    
    // Show loading state
    const submitBtn = this.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
    submitBtn.disabled = true;
    contactForm.classList.add('submitting');
    
    // Simulate form submission (replace with actual API call)
    setTimeout(() => {
      // Success message
      showMessage(`Thank you ${name}! Your message has been sent successfully. We'll get back to you at ${email} within 24 hours.`, 'success');
      
      // Reset form
      contactForm.reset();
      
      // Reset button
      submitBtn.innerHTML = originalBtnText;
      submitBtn.disabled = false;
      contactForm.classList.remove('submitting');
      
      // Track conversion (for analytics)
      if (typeof gtag !== 'undefined') {
        gtag('event', 'form_submit', {
          event_category: 'contact',
          event_label: 'Contact form submission'
        });
      }
    }, 1500);
  });
}

// ========== SHOW MESSAGE FUNCTION ==========
function showMessage(message, type) {
  // Remove existing message
  const existingMessage = document.querySelector('.success-message, .error-message');
  if (existingMessage) {
    existingMessage.remove();
  }
  
  // Create new message
  const messageDiv = document.createElement('div');
  messageDiv.className = type === 'success' ? 'success-message' : 'error-message';
  messageDiv.innerHTML = `<i class="fa-solid fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i> ${message}`;
  
  // Insert after form
  const bottomRow = document.querySelector('.bottom-row');
  if (bottomRow) {
    bottomRow.parentNode.insertBefore(messageDiv, bottomRow.nextSibling);
  }
  
  // Auto remove after 5 seconds
  setTimeout(() => {
    messageDiv.style.opacity = '0';
    messageDiv.style.transition = 'opacity 0.3s ease';
    setTimeout(() => messageDiv.remove(), 300);
  }, 5000);
}

// ========== FAQ BUTTON REDIRECT ==========
if (faqBtn) {
  faqBtn.addEventListener('click', () => {
    // Smooth scroll to FAQ section
    const faqSection = document.querySelector('.faq-section');
    if (faqSection) {
      faqSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

// ========== ADD CURRENT YEAR TO FOOTER ==========
document.addEventListener('DOMContentLoaded', function() {
  const footerYear = document.querySelector('.footer-bottom p');
  if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace('2026', year);
  }
  
  // Add input validation styling
  const inputs = document.querySelectorAll('.input-group input, .input-group textarea');
  inputs.forEach(input => {
    input.addEventListener('blur', function() {
      if (this.value.trim() !== '') {
        this.style.borderColor = '#bbf7d0';
      } else {
        this.style.borderColor = '#fecaca';
      }
    });
    
    input.addEventListener('focus', function() {
      this.style.borderColor = '#4f46ff';
    });
  });
});

// ========== TRACK PAGE VIEW FOR ANALYTICS ==========
if (typeof gtag !== 'undefined') {
  gtag('event', 'page_view', {
    page_title: 'Contact Us - BG Remover',
    page_location: window.location.href
  });
}

// ========== CONSOLE LOG FOR DEBUGGING ==========
console.log('Contact page loaded - Form validation ready');
console.log('FAQ toggle functionality active');